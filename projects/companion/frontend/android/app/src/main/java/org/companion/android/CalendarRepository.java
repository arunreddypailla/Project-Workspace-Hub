package org.companion.android;

import android.Manifest;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.provider.CalendarContract;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.TimeZone;

final class CalendarRepository {
    private final Context context;

    CalendarRepository(Context context) {
        this.context = context.getApplicationContext();
    }

    List<CalendarEntry> todayEntries() {
        if (!hasCalendarAccess()) return List.of();
        LocalDate today = LocalDate.now();
        long start = today.atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        long end = today.plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        List<CalendarEntry> entries = new ArrayList<>();
        String[] projection = {
                CalendarContract.Instances.EVENT_ID,
                CalendarContract.Instances.TITLE,
                CalendarContract.Instances.BEGIN,
                CalendarContract.Instances.END,
                CalendarContract.Instances.EVENT_LOCATION
        };
        try (Cursor cursor = context.getContentResolver().query(
                CalendarContract.Instances.CONTENT_URI.buildUpon()
                        .appendPath(Long.toString(start))
                        .appendPath(Long.toString(end))
                        .build(),
                projection,
                null,
                null,
                CalendarContract.Instances.BEGIN + " ASC")) {
            if (cursor != null) {
                while (cursor.moveToNext()) {
                    entries.add(new CalendarEntry(
                            cursor.getLong(0),
                            cursor.getString(1),
                            cursor.getLong(2),
                            cursor.getLong(3),
                            cursor.isNull(4) ? "" : cursor.getString(4)));
                }
            }
        } catch (RuntimeException exception) {
            throw new IllegalStateException("Could not read the Android calendar: " + exception.getMessage(), exception);
        }
        return entries;
    }

    void addEntry(String title, LocalDateTime start, LocalDateTime end, String location, boolean addReminder)
            throws Exception {
        if (!hasCalendarAccess()) throw new IllegalStateException("Allow Companion calendar access in Android Settings.");
        long calendarId = writableCalendarId();
        ZoneId zone = ZoneId.systemDefault();
        long beginMillis = start.atZone(zone).toInstant().toEpochMilli();
        long endMillis = end.atZone(zone).toInstant().toEpochMilli();
        if (endMillis <= beginMillis) endMillis = beginMillis + 15 * 60_000L;

        ContentValues event = new ContentValues();
        event.put(CalendarContract.Events.CALENDAR_ID, calendarId);
        event.put(CalendarContract.Events.TITLE, title);
        event.put(CalendarContract.Events.DTSTART, beginMillis);
        event.put(CalendarContract.Events.DTEND, endMillis);
        event.put(CalendarContract.Events.EVENT_TIMEZONE, TimeZone.getDefault().getID());
        event.put(CalendarContract.Events.EVENT_LOCATION, location);
        event.put(CalendarContract.Events.HAS_ALARM, addReminder ? 1 : 0);
        var uri = context.getContentResolver().insert(CalendarContract.Events.CONTENT_URI, event);
        if (uri == null) throw new IllegalStateException("Android did not create the calendar entry.");
        if (addReminder) {
            long eventId = ContentUris.parseId(uri);
            ContentValues reminder = new ContentValues();
            reminder.put(CalendarContract.Reminders.EVENT_ID, eventId);
            reminder.put(CalendarContract.Reminders.MINUTES, 0);
            reminder.put(CalendarContract.Reminders.METHOD, CalendarContract.Reminders.METHOD_ALERT);
            if (context.getContentResolver().insert(CalendarContract.Reminders.CONTENT_URI, reminder) == null) {
                throw new IllegalStateException("The calendar entry was created, but its reminder could not be added.");
            }
        }
    }

    private long writableCalendarId() {
        String[] projection = {CalendarContract.Calendars._ID};
        String selection = CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL + " >= ?";
        String[] args = {Integer.toString(CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR)};
        try (Cursor cursor = context.getContentResolver().query(
                CalendarContract.Calendars.CONTENT_URI,
                projection,
                selection,
                args,
                CalendarContract.Calendars.IS_PRIMARY + " DESC, " + CalendarContract.Calendars._ID + " ASC")) {
            if (cursor != null && cursor.moveToFirst()) return cursor.getLong(0);
        }
        throw new IllegalStateException("No writable Android calendar is available.");
    }

    boolean hasCalendarAccess() {
        return context.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED
                && context.checkSelfPermission(Manifest.permission.WRITE_CALENDAR) == PackageManager.PERMISSION_GRANTED;
    }

    static final class CalendarEntry {
        final long id;
        final String title;
        final long startMillis;
        final long endMillis;
        final String location;

        CalendarEntry(long id, String title, long startMillis, long endMillis, String location) {
            this.id = id;
            this.title = title;
            this.startMillis = startMillis;
            this.endMillis = endMillis;
            this.location = location;
        }

        String displayTime() {
            return java.time.format.DateTimeFormatter.ofPattern("h:mm a")
                    .withZone(ZoneId.systemDefault())
                    .format(Instant.ofEpochMilli(startMillis));
        }
    }
}
