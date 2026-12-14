package com.wingscoreonline.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.net.URL;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Play-Protect-safe updater companion plugin:
 * - Reads installed app version & background check diagnostics.
 * - Cleans any leftover cache/updates files from older releases.
 * - Opens verified official GitHub HTTPS release links in Android's native browser
 *   (zero REQUEST_INSTALL_PACKAGES, zero FileProvider, zero in-app APK binary dropping).
 */
@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();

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

    public static boolean isTrustedUpdateHost(String urlStr) {
        if (urlStr == null) return false;
        String trimmed = urlStr.trim();
        if (!trimmed.toLowerCase(Locale.ROOT).startsWith("https://")) return false;
        try {
            String host = new URL(trimmed).getHost();
            if (host == null) return false;
            String h = host.toLowerCase(Locale.ROOT);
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

    @PluginMethod
    public void openReleaseUrl(PluginCall call) {
        if (!BuildConfig.ENABLE_SIDELOAD_UPDATER) {
            call.reject("Las descargas externas están deshabilitadas en este canal.");
            return;
        }
        String url = call.getString("url");
        if (url == null || url.trim().isEmpty()) {
            call.reject("Enlace de actualización vacío.");
            return;
        }
        final String cleanUrl = url.trim();
        if (!isTrustedUpdateHost(cleanUrl)) {
            call.reject("Solo se permiten enlaces HTTPS oficiales en GitHub.");
            return;
        }
        try {
            Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(cleanUrl));
            browserIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(browserIntent);

            JSObject res = new JSObject();
            res.put("status", "browser_opened");
            call.resolve(res);
        } catch (Exception e) {
            call.reject("No se pudo abrir el navegador para descargar la actualización: " + e.getMessage());
        }
    }
}
