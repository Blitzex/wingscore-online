package com.wingscoreonline.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Lightweight, non-exported BroadcastReceiver for sideload update checks:
 * - ACTION_MY_PACKAGE_REPLACED: immediately re-arms background update checks after an APK update.
 * - ACTION_CHECK_APP_UPDATE: runs a quick HTTPS check via goAsync() and re-arms the next check.
 */
public final class UpdateAlarmReceiver extends BroadcastReceiver {

    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!BuildConfig.ENABLE_SIDELOAD_UPDATER || context == null || intent == null) {
            return;
        }
        String action = intent.getAction();
        final Context appCtx = context.getApplicationContext();

        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            UpdateCheckWorker.schedulePeriodicCheck(appCtx);
            return;
        }

        if (UpdateCheckWorker.ACTION_CHECK_APP_UPDATE.equals(action)) {
            final PendingResult pending = goAsync();
            EXECUTOR.execute(() -> {
                try {
                    UpdateCheckWorker.runBackgroundCheckSync(appCtx, "alarm", false);
                } catch (Exception ignored) {
                } finally {
                    UpdateCheckWorker.scheduleJob(appCtx);
                    UpdateCheckWorker.scheduleNextAlarm(appCtx, UpdateCheckWorker.CHECK_INTERVAL_MS);
                    pending.finish();
                }
            });
        }
    }
}
