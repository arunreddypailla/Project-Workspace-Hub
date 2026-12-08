package org.companion.android;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import java.util.Calendar;

final class CheckInScheduler {
    private static final String PREFERENCES = "companion.android";
    private static final String ENABLED_KEY = "dailyCheckInEnabled";
    private static final String HOUR_KEY = "dailyCheckInHour";
    private static final String MINUTE_KEY = "dailyCheckInMinute";

    private CheckInScheduler() {
    }

    static void schedule(Context context, int hour, int minute) {
        SharedPreferences preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
        preferences.edit()
                .putBoolean(ENABLED_KEY, true)
                .putInt(HOUR_KEY, hour)
                .putInt(MINUTE_KEY, minute)
                .apply();
        installAlarm(context, hour, minute);
    }

    static void cancel(Context context) {
        context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
                .edit().putBoolean(ENABLED_KEY, false).apply();
        AlarmManager manager = context.getSystemService(AlarmManager.class);
        if (manager != null) manager.cancel(pendingIntent(context));
    }

    static void restore(Context context) {
        SharedPreferences preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
        if (preferences.getBoolean(ENABLED_KEY, false)) {
            installAlarm(context, preferences.getInt(HOUR_KEY, 9), preferences.getInt(MINUTE_KEY, 0));
        }
    }

    static boolean isEnabled(Context context) {
        return context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
                .getBoolean(ENABLED_KEY, false);
    }

    static String scheduledTime(Context context) {
        SharedPreferences preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
        return String.format("%d:%02d",
                preferences.getInt(HOUR_KEY, 9), preferences.getInt(MINUTE_KEY, 0));
    }

    private static void installAlarm(Context context, int hour, int minute) {
        AlarmManager manager = context.getSystemService(AlarmManager.class);
        if (manager == null) throw new IllegalStateException("Android notifications are unavailable.");
        Calendar next = Calendar.getInstance();
        next.set(Calendar.HOUR_OF_DAY, hour);
        next.set(Calendar.MINUTE, minute);
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        if (next.getTimeInMillis() <= System.currentTimeMillis()) next.add(Calendar.DAY_OF_YEAR, 1);
        manager.setInexactRepeating(
                AlarmManager.RTC_WAKEUP,
                next.getTimeInMillis(),
                AlarmManager.INTERVAL_DAY,
                pendingIntent(context));
    }

    private static PendingIntent pendingIntent(Context context) {
        Intent intent = new Intent(context, DailyCheckInReceiver.class);
        return PendingIntent.getBroadcast(
                context,
                7201,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
