package com.wingscoreonline.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloading = new AtomicBoolean(false);

    public static void cleanUpdateCache(Context ctx) {
        if (ctx == null) return;
        cleanUpdateCacheDir(new File(ctx.getCacheDir(), "updates"));
    }

    public static int cleanUpdateCacheDir(File updatesDir) {
        int removed = 0;
        if (updatesDir == null || !updatesDir.exists() || !updatesDir.isDirectory()) {
            return 0;
        }
        File[] files = updatesDir.listFiles();
        if (files != null) {
            for (File f : files) {
                if (f.isFile() && f.delete()) {
                    removed++;
                }
            }
        }
        return removed;
    }

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            String pkg = getContext().getPackageName();
            PackageInfo info = pm.getPackageInfo(pkg, 0);
            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;

            JSObject ret = new JSObject();
            ret.put("versionCode", versionCode);
            ret.put("versionName", info.versionName != null ? info.versionName : "1.0.0");
            ret.put("packageName", pkg);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudo obtener la versión de la app: " + e.getMessage());
        }
    }

    @PluginMethod
    public void canRequestPackageInstalls(PluginCall call) {
        boolean allowed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            allowed = getContext().getPackageManager().canRequestPackageInstalls();
        }
        JSObject ret = new JSObject();
        ret.put("allowed", allowed);
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void openAppBatterySettings(PluginCall call) {
        try {
            Intent intent = new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("No se pudieron abrir los ajustes de la aplicación: " + e.getMessage());
        }
    }

    private JSObject diagnosticsToJs(UpdateCheckWorker.Diagnostics d) {
        JSObject ret = new JSObject();
        ret.put("notificationsGranted", d.notificationsGranted);
        ret.put("updateChannelEnabled", d.updateChannelEnabled);
        ret.put("ignoringBatteryOptimizations", d.ignoringBatteryOptimizations);
        ret.put("jobScheduled", d.jobScheduled);
        ret.put("lastCheckAtMs", d.lastCheckAtMs);
        ret.put("lastCheckSource", d.lastCheckSource);
        ret.put("lastCheckResult", d.lastCheckResult);
        ret.put("lastRemoteVersion", d.lastRemoteVersion);
        ret.put("checkCount", d.checkCount);
        return ret;
    }

    @PluginMethod
    public void getBackgroundUpdaterStatus(PluginCall call) {
        try {
            UpdateCheckWorker.Diagnostics d = UpdateCheckWorker.getDiagnostics(getContext());
            call.resolve(diagnosticsToJs(d));
        } catch (Exception e) {
            call.reject("No se pudo leer el estado de avisos en segundo plano: " + e.getMessage());
        }
    }

    @PluginMethod
    public void runBackgroundCheckNow(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        executor.execute(() -> {
            try {
                UpdateCheckWorker.schedulePeriodicCheck(appCtx);
                UpdateCheckWorker.runBackgroundCheckSync(appCtx, "manual", true);
                UpdateCheckWorker.Diagnostics d = UpdateCheckWorker.getDiagnostics(appCtx);
                call.resolve(diagnosticsToJs(d));
            } catch (Exception e) {
                call.reject("Error al ejecutar el chequeo en segundo plano: " + e.getMessage());
            }
        });
    }

    static boolean isTrustedUpdateHost(String urlStr) {
        if (urlStr == null || !urlStr.startsWith("https://")) return false;
        try {
            String host = new URL(urlStr).getHost();
            if (host == null) return false;
            String h = host.toLowerCase(java.util.Locale.ROOT);
            return h.equals("github.com")
                || h.equals("raw.githubusercontent.com")
                || h.equals("objects.githubusercontent.com")
                || h.equals("release-assets.githubusercontent.com")
                || h.endsWith(".githubusercontent.com");
        } catch (Exception ignored) {
            return false;
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        if (!BuildConfig.ENABLE_SIDELOAD_UPDATER) {
            call.reject("Las actualizaciones directas por APK están deshabilitadas en este canal.");
            return;
        }

        String apkUrl = call.getString("apkUrl");
        String fileName = call.getString("fileName", "WingScore-Online-update.apk");

        if (apkUrl == null || apkUrl.trim().isEmpty()) {
            call.reject("URL del APK vacía.");
            return;
        }
        final String cleanUrl = apkUrl.trim();
        if (!isTrustedUpdateHost(cleanUrl)) {
            call.reject("Solo se permiten descargas HTTPS desde el repositorio oficial en GitHub.");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && !getContext().getPackageManager().canRequestPackageInstalls()) {
            Intent permIntent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(permIntent);

            JSObject res = new JSObject();
            res.put("status", "permission_required");
            res.put("message", "Activa 'Permitir desde esta fuente' en Android y vuelve a pulsar Actualizar.");
            call.resolve(res);
            return;
        }

        if (!downloading.compareAndSet(false, true)) {
            call.reject("Ya hay una descarga de actualización en curso.");
            return;
        }

        final Context appCtx = getContext().getApplicationContext();
        final String safeFileName = (fileName != null && fileName.endsWith(".apk"))
            ? fileName.replaceAll("[^a-zA-Z0-9._-]", "_")
            : "WingScore-Online-update.apk";

        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                // Rule: always clear previous update cache before downloading
                cleanUpdateCache(appCtx);

                File updatesDir = new File(appCtx.getCacheDir(), "updates");
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    call.reject("No se pudo crear la carpeta temporal de actualización.");
                    return;
                }
                File targetFile = new File(updatesDir, safeFileName);

                // Follow up to 6 HTTPS redirects safely (strictly within trusted GitHub CDN hosts)
                String currentUrl = cleanUrl;
                int redirects = 0;
                while (redirects < 6) {
                    if (!isTrustedUpdateHost(currentUrl)) {
                        call.reject("Solo se permiten redirecciones HTTPS dentro de GitHub.");
                        return;
                    }
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("User-Agent", "WingScore-Online-Android");
                    int code = conn.getResponseCode();
                    if (code == HttpURLConnection.HTTP_MOVED_TEMP
                        || code == HttpURLConnection.HTTP_MOVED_PERM
                        || code == HttpURLConnection.HTTP_SEE_OTHER
                        || code == 307
                        || code == 308) {
                        String location = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (location == null || location.isEmpty()) {
                            call.reject("Redirección inválida al descargar la APK.");
                            return;
                        }
                        currentUrl = new URL(url, location).toString();
                        redirects++;
                    } else {
                        break;
                    }
                }

                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    call.reject("Error HTTP " + status + " al descargar la APK.");
                    return;
                }

                long totalBytes = conn.getContentLengthLong();
                long downloaded = 0;

                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(targetFile)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    int lastPercent = -1;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        downloaded += read;
                        if (totalBytes > 0) {
                            int pct = (int) ((downloaded * 100L) / totalBytes);
                            if (pct != lastPercent && (pct % 5 == 0 || pct == 100)) {
                                lastPercent = pct;
                                JSObject ev = new JSObject();
                                ev.put("percent", pct);
                                ev.put("downloadedBytes", downloaded);
                                ev.put("totalBytes", totalBytes);
                                notifyListeners("downloadProgress", ev);
                            }
                        }
                    }
                    out.flush();
                }

                // Verify APK is a valid ZIP/APK archive (magic bytes PK\x03\x04) before launching installer
                if (targetFile.length() < 10240) {
                    //noinspection ResultOfMethodCallIgnored
                    targetFile.delete();
                    call.reject("El archivo descargado es demasiado pequeño o no es una APK válida.");
                    return;
                }
                byte[] header = new byte[4];
                try (FileInputStream fis = new FileInputStream(targetFile)) {
                    if (fis.read(header) != 4
                        || header[0] != 0x50
                        || header[1] != 0x4B
                        || header[2] != 0x03
                        || header[3] != 0x04) {
                        //noinspection ResultOfMethodCallIgnored
                        targetFile.delete();
                        call.reject("El enlace no devolvió una APK válida.");
                        return;
                    }
                }

                // Verify downloaded APK belongs strictly to THIS packageId before launching installer
                PackageInfo archiveInfo = appCtx.getPackageManager()
                    .getPackageArchiveInfo(targetFile.getAbsolutePath(), 0);
                if (archiveInfo == null || !appCtx.getPackageName().equals(archiveInfo.packageName)) {
                    //noinspection ResultOfMethodCallIgnored
                    targetFile.delete();
                    call.reject("La APK descargada no corresponde a WingScore Online.");
                    return;
                }

                Uri apkUri = FileProvider.getUriForFile(
                    appCtx,
                    appCtx.getPackageName() + ".fileprovider",
                    targetFile
                );

                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                appCtx.startActivity(installIntent);

                JSObject res = new JSObject();
                res.put("status", "installer_launched");
                res.put("bytes", downloaded);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Error al descargar o instalar la APK: " + e.getMessage());
            } finally {
                downloading.set(false);
                if (conn != null) conn.disconnect();
            }
        });
    }
}
