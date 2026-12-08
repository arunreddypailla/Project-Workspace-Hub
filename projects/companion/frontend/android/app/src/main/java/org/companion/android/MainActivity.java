package org.companion.android;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.TimePickerDialog;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.provider.CalendarContract;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.InputMethodManager;
import android.content.Context;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.TimePicker;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final int REQUEST_CALENDAR = 100;
    private static final int REQUEST_NOTIFICATIONS = 101;
    private static final int COLOR_GREEN = Color.rgb(82, 98, 74);
    private static final int COLOR_INK = Color.rgb(44, 45, 40);
    private static final int COLOR_MUTED = Color.rgb(119, 120, 112);

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private CompanionData data;
    private CalendarRepository calendar;
    private LinearLayout root;
    private LinearLayout content;
    private String currentTab = "Today";
    private int pendingReminderHour = 9;
    private int pendingReminderMinute;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(247, 246, 242));
        getWindow().setNavigationBarColor(Color.rgb(247, 246, 242));
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        data = new CompanionData(this);
        calendar = new CalendarRepository(this);
        render();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (data != null && "Today".equals(currentTab)) render();
    }

    @Override
    protected void onDestroy() {
        executor.shutdownNow();
        super.onDestroy();
    }

    private void render() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(247, 246, 242));

        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(20), dp(14), dp(20), dp(12));
        TextView title = text("companion.", 22, COLOR_GREEN, true);
        title.setTypeface(Typeface.SERIF, Typeface.BOLD_ITALIC);
        header.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        TextView date = text(LocalDate.now().format(DateTimeFormatter.ofPattern("EEE, MMM d")), 13, COLOR_MUTED, false);
        header.addView(date);
        root.addView(header);

        ScrollView scroll = new ScrollView(this);
        content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(16), dp(8), dp(16), dp(14));
        scroll.addView(content);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));

        LinearLayout navigation = new LinearLayout(this);
        navigation.setBackgroundColor(Color.WHITE);
        String[] tabs = {"Today", "Goals", "Chat"};
        for (String tab : tabs) {
            Button button = button(tab, tab.equals(currentTab) ? COLOR_GREEN : COLOR_MUTED);
            navigation.addView(button, new LinearLayout.LayoutParams(0, dp(52), 1));
            button.setOnClickListener(v -> {
                currentTab = tab;
                render();
            });
        }
        root.addView(navigation);
        setContentView(root);

        if ("Goals".equals(currentTab)) showGoals();
        else if ("Chat".equals(currentTab)) showChat();
        else showToday();
    }

    private void showToday() {
        card("Make today count.", "A little clarity goes a long way. Let’s make room for what matters to you.");
        JSONArray goals = data.getGoals();
        int eventCount = 0;
        if (calendar.hasCalendarAccess()) {
            try { eventCount = calendar.todayEntries().size(); }
            catch (RuntimeException exception) { message(exception.getMessage()); }
        }
        card(goals.length() + " goals · " + eventCount + " plans today", "Progress, not perfection.");

        section("Today’s Android calendar");
        if (!calendar.hasCalendarAccess()) {
            action("Connect Android Calendar", () -> requestCalendarAccess(null));
        } else {
            try {
                var events = calendar.todayEntries();
                if (events.isEmpty()) label("Nothing scheduled. Make some space for what matters.");
                for (CalendarRepository.CalendarEntry event : events) {
                    label(event.displayTime() + "  " + event.title);
                    if (!event.location.isEmpty()) muted(event.location);
                }
            } catch (RuntimeException exception) {
                label(exception.getMessage());
            }
        }
        action("＋  Add calendar event", () -> requestCalendarAccess(false));
        action("＋  Add task with a calendar reminder", () -> requestCalendarAccess(true));

        section("A gentle nudge");
        String status = CheckInScheduler.isEnabled(this)
                ? "Daily check-in is on · " + CheckInScheduler.scheduledTime(this)
                : "No daily reminder scheduled.";
        muted(status + " Android may delay notifications to save battery.");
        action(CheckInScheduler.isEnabled(this) ? "Turn off daily check-in" : "Set a daily check-in",
                () -> {
                    if (CheckInScheduler.isEnabled(this)) {
                        CheckInScheduler.cancel(this);
                        render();
                    } else {
                        chooseCheckInTime();
                    }
                });

        section("Your focus");
        if (goals.length() == 0) muted("Your next chapter can start with one intention.");
        for (int i = 0; i < Math.min(3, goals.length()); i++) {
            JSONObject goal = goals.optJSONObject(i);
            if (goal != null) {
                label(goal.optString("title"));
                String nextStep = goal.optString("nextStep");
                muted(nextStep.isEmpty() ? "Choose one small next step." : nextStep);
            }
        }
        action("Review your goals", () -> switchTab("Goals"));

        section("AI companion");
        EditText server = input("Spring server URL (for this Android phone)", data.getServerUrl(), false);
        server.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        content.addView(server, matchWrap());
        action("Save server address", () -> {
            String value = server.getText().toString().trim();
            if (!value.startsWith("http://") && !value.startsWith("https://")) {
                message("Enter a server address starting with http:// or https://.");
                return;
            }
            data.setServerUrl(value);
            hideKeyboard(server);
            message("Server address saved on this phone.");
        });
        muted("For local testing, use your computer’s Wi-Fi IP (for example http://192.168.1.20:8080). localhost means this phone. Use HTTPS on public networks.");
    }

    private void showGoals() {
        card("Your goals", "Keep it kind and realistic. Your goals and check-ins stay on this phone.");
        action("＋  Add a goal", this::addGoal);
        JSONArray goals = data.getGoals();
        if (goals.length() == 0) muted("Your next chapter can start with one intention.");
        for (int i = 0; i < goals.length(); i++) {
            JSONObject goal = goals.optJSONObject(i);
            if (goal == null) continue;
            String id = goal.optString("id");
            String title = goal.optString("title");
            String nextStep = goal.optString("nextStep");
            int checkIns = goal.optInt("checkInCount");
            section(title);
            muted(nextStep.isEmpty() ? "Choose a small next step." : nextStep);
            muted(checkIns + " check-ins");
            action("Check in", () -> checkIn(id));
            action("Delete goal", () -> deleteGoal(id));
        }
    }

    private void showChat() {
        card("Your Companion", "A thoughtful partner for your goals, plans, and everyday questions.");
        JSONArray messages = data.getMessages();
        if (messages.length() == 0) muted("Ask a question, reflect on a goal, or work out one small next step.");
        for (int i = 0; i < messages.length(); i++) {
            JSONObject item = messages.optJSONObject(i);
            if (item == null) continue;
            String role = item.optString("role");
            label(("user".equals(role) ? "You" : "Companion") + "  ·  " + item.optString("content"));
        }
        EditText composer = input("Share what’s on your mind…", "", true);
        content.addView(composer, matchWrap());
        action("Send message", () -> sendChat(composer));
        action("Clear conversation history", () -> new AlertDialog.Builder(this)
                .setTitle("Clear conversation?")
                .setMessage("This deletes the saved chat history on this phone.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Clear", (dialog, which) -> {
                    data.saveMessages(new JSONArray());
                    render();
                }).show());
        muted("Messages and recent chat context are sent to your configured server for replies. Saved chat history stays on this phone.");
    }

    private void sendChat(EditText composer) {
        String message = composer.getText().toString().trim();
        if (message.isEmpty()) return;
        JSONArray history = data.getMessages();
        JSONArray goals = data.getGoals();
        try {
            JSONArray updated = new JSONArray(history.toString());
            updated.put(CompanionData.newMessage("user", message));
            data.saveMessages(updated);
        } catch (JSONException exception) {
            message("Could not save your message on this phone.");
            return;
        }
        hideKeyboard(composer);
        render();
        muted("Companion is thinking…");
        executor.execute(() -> {
            try {
                String reply = CompanionApi.reply(data.getServerUrl(), message, history, goals);
                runOnUiThread(() -> {
                    try {
                        JSONArray updated = data.getMessages();
                        updated.put(CompanionData.newMessage("assistant", reply));
                        data.saveMessages(updated);
                        render();
                    } catch (JSONException exception) {
                        message("The reply arrived, but could not be saved on this phone.");
                    }
                });
            } catch (Exception exception) {
                runOnUiThread(() -> message("Could not reach Companion: " + exception.getMessage()));
            }
        });
    }

    private void addGoal() {
        EditText title = input("What would you like to work toward?", "", false);
        new AlertDialog.Builder(this)
                .setTitle("Add a goal")
                .setView(title)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Add", (dialog, which) -> {
                    String value = title.getText().toString().trim();
                    if (value.isEmpty()) return;
                    JSONArray goals = data.getGoals();
                    try {
                        goals.put(0, CompanionData.newGoal(value));
                        data.saveGoals(goals);
                        render();
                    } catch (JSONException exception) {
                        message("Could not save your goal.");
                    }
                }).show();
    }

    private void deleteGoal(String id) {
        JSONArray saved = data.getGoals();
        JSONArray updated = new JSONArray();
        for (int i = 0; i < saved.length(); i++) {
            JSONObject goal = saved.optJSONObject(i);
            if (goal != null && !id.equals(goal.optString("id"))) updated.put(goal);
        }
        data.saveGoals(updated);
        render();
    }

    private void checkIn(String id) {
        JSONObject goal = findGoal(id);
        if (goal == null) return;
        LinearLayout form = vertical();
        EditText nextStep = input("One small next step", goal.optString("nextStep"), false);
        EditText reflection = input("What went well, or got in the way?", "", true);
        form.addView(nextStep, matchWrap());
        form.addView(reflection, matchWrap());
        new AlertDialog.Builder(this)
                .setTitle(goal.optString("title"))
                .setView(form)
                .setNegativeButton("Cancel", null)
                .setNeutralButton("Reflect with Companion", (dialog, which) -> {
                    String note = reflection.getText().toString().trim();
                    if (note.isEmpty()) {
                        message("Add a short reflection first.");
                        return;
                    }
                    saveCheckIn(goal, nextStep.getText().toString(), note);
                    askGoalCoach(goal, nextStep.getText().toString(), note);
                })
                .setPositiveButton("Save check-in", (dialog, which) ->
                        saveCheckIn(goal, nextStep.getText().toString(), reflection.getText().toString()))
                .show();
    }

    private void saveCheckIn(JSONObject goal, String nextStep, String note) {
        JSONArray saved = data.getGoals();
        try {
            for (int i = 0; i < saved.length(); i++) {
                JSONObject current = saved.optJSONObject(i);
                if (current == null || !goal.optString("id").equals(current.optString("id"))) continue;
                current.put("nextStep", nextStep.trim());
                current.put("checkInCount", current.optInt("checkInCount") + 1);
                current.put("lastCheckInAt", System.currentTimeMillis());
                current.put("lastCheckInNote", note.trim());
                break;
            }
        } catch (JSONException exception) {
            message("Could not save your goal check-in.");
            return;
        }
        data.saveGoals(saved);
        render();
    }

    private void askGoalCoach(JSONObject goal, String nextStep, String note) {
        String prompt = "I’m checking in on my goal: " + goal.optString("title")
                + ". My next step is: " + (nextStep.isBlank() ? "not chosen yet" : nextStep.trim())
                + ". My reflection: " + note.trim()
                + ". Please acknowledge this without judgment and suggest one realistic next step.";
        JSONArray history = data.getMessages();
        JSONArray goals = data.getGoals();
        executor.execute(() -> {
            try {
                String reply = CompanionApi.reply(data.getServerUrl(), prompt, history, goals);
                runOnUiThread(() -> {
                    try {
                        JSONArray updated = data.getMessages();
                        updated.put(CompanionData.newMessage("user", prompt));
                        updated.put(CompanionData.newMessage("assistant", reply));
                        data.saveMessages(updated);
                        new AlertDialog.Builder(this)
                                .setTitle("Your Companion")
                                .setMessage(reply)
                                .setPositiveButton("Done", (dialog, which) -> {
                                    if ("Chat".equals(currentTab)) render();
                                }).show();
                    } catch (JSONException exception) {
                        message("The coaching reply could not be saved.");
                    }
                });
            } catch (Exception exception) {
                runOnUiThread(() -> message("Could not reach Companion: " + exception.getMessage()));
            }
        });
    }

    private JSONObject findGoal(String id) {
        JSONArray goals = data.getGoals();
        for (int i = 0; i < goals.length(); i++) {
            JSONObject goal = goals.optJSONObject(i);
            if (goal != null && id.equals(goal.optString("id"))) return goal;
        }
        return null;
    }

    private void requestCalendarAccess(Boolean addReminder) {
        if (calendar.hasCalendarAccess()) {
            if (addReminder == null) render();
            else showCalendarEntry(addReminder);
            return;
        }
        pendingCalendarAction = addReminder;
        requestPermissions(new String[]{Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR},
                REQUEST_CALENDAR);
    }

    private Boolean pendingCalendarAction;

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_CALENDAR) {
            boolean granted = grantResults.length >= 2
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED
                    && grantResults[1] == PackageManager.PERMISSION_GRANTED;
            if (!granted) {
                message("Allow calendar access in Android Settings to read or add calendar entries.");
                return;
            }
            if (pendingCalendarAction == null) render();
            else showCalendarEntry(pendingCalendarAction);
            pendingCalendarAction = null;
        } else if (requestCode == REQUEST_NOTIFICATIONS) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                CheckInScheduler.schedule(this, pendingReminderHour, pendingReminderMinute);
                render();
            } else {
                message("Allow notifications in Android Settings to receive daily check-ins.");
            }
        }
    }

    private void showCalendarEntry(boolean addReminder) {
        LinearLayout form = vertical();
        EditText title = input(addReminder ? "Task or reminder title" : "Event title", "", false);
        EditText location = input("Location (optional)", "", false);
        LocalDateTime initial = LocalDateTime.now().withSecond(0).withNano(0).plusMinutes(5);
        EditText date = input("Date (YYYY-MM-DD)", initial.toLocalDate().toString(), false);
        EditText time = input("Time (HH:MM)", initial.toLocalTime().toString(), false);
        form.addView(title, matchWrap());
        form.addView(location, matchWrap());
        form.addView(date, matchWrap());
        form.addView(time, matchWrap());
        new AlertDialog.Builder(this)
                .setTitle(addReminder ? "Add task and reminder" : "Add calendar event")
                .setView(form)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Add", (dialog, which) -> {
                    try {
                        LocalDate localDate = LocalDate.parse(date.getText().toString().trim());
                        LocalDateTime start = LocalDateTime.of(
                                localDate,
                                java.time.LocalTime.parse(time.getText().toString().trim()));
                        calendar.addEntry(title.getText().toString().trim(), start,
                                start.plusHours(1), location.getText().toString().trim(), addReminder);
                        message(addReminder
                                ? "Task added to the Android calendar with an alert."
                                : "Event added to your Android calendar.");
                        render();
                    } catch (Exception exception) {
                        message("Could not add the calendar entry: " + exception.getMessage());
                    }
                }).show();
    }

    private void chooseCheckInTime() {
        int hour = 9;
        int minute = 0;
        try {
            String[] parts = CheckInScheduler.scheduledTime(this).split(":");
            hour = Integer.parseInt(parts[0]);
            minute = Integer.parseInt(parts[1]);
        } catch (RuntimeException ignored) {
            // Use the default time when no previous reminder has been set.
        }
        new TimePickerDialog(this, (TimePicker view, int selectedHour, int selectedMinute) -> {
            pendingReminderHour = selectedHour;
            pendingReminderMinute = selectedMinute;
            if (Build.VERSION.SDK_INT >= 33
                    && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQUEST_NOTIFICATIONS);
            } else {
                CheckInScheduler.schedule(this, selectedHour, selectedMinute);
                render();
            }
        }, hour, minute, false).show();
    }

    private void switchTab(String tab) {
        currentTab = tab;
        render();
    }

    private void section(String value) {
        TextView view = text(value.toUpperCase(), 12, COLOR_GREEN, true);
        view.setLetterSpacing(0.08f);
        view.setPadding(dp(4), dp(19), dp(4), dp(7));
        content.addView(view);
    }

    private void card(String title, String subtitle) {
        LinearLayout card = vertical();
        card.setBackgroundColor(Color.WHITE);
        card.setPadding(dp(17), dp(17), dp(17), dp(14));
        TextView heading = text(title, 23, COLOR_INK, true);
        heading.setTypeface(Typeface.SERIF, Typeface.NORMAL);
        card.addView(heading);
        TextView description = text(subtitle, 13, COLOR_MUTED, false);
        description.setPadding(0, dp(6), 0, 0);
        card.addView(description);
        LinearLayout.LayoutParams params = matchWrap();
        params.bottomMargin = dp(8);
        content.addView(card, params);
    }

    private void label(String value) {
        TextView view = text(value, 15, COLOR_INK, false);
        view.setPadding(dp(5), dp(7), dp(5), dp(5));
        content.addView(view);
    }

    private void muted(String value) {
        TextView view = text(value, 12, COLOR_MUTED, false);
        view.setPadding(dp(5), dp(3), dp(5), dp(5));
        content.addView(view);
    }

    private void action(String value, Runnable runnable) {
        Button button = button(value, COLOR_GREEN);
        button.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
        content.addView(button, matchWrap());
        button.setOnClickListener(view -> runnable.run());
    }

    private Button button(String value, int color) {
        Button button = new Button(this);
        button.setText(value);
        button.setTextColor(color);
        button.setAllCaps(false);
        button.setMinHeight(dp(44));
        return button;
    }

    private TextView text(String value, int size, int color, boolean bold) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        if (bold) view.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return view;
    }

    private EditText input(String hint, String initial, boolean multiline) {
        EditText edit = new EditText(this);
        edit.setHint(hint);
        edit.setText(initial);
        edit.setTextSize(15);
        edit.setSingleLine(!multiline);
        if (multiline) {
            edit.setGravity(Gravity.TOP | Gravity.START);
            edit.setMinLines(2);
            edit.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        }
        return edit;
    }

    private LinearLayout vertical() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        return layout;
    }

    private LinearLayout.LayoutParams matchWrap() {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void message(String value) {
        Toast.makeText(this, value, Toast.LENGTH_LONG).show();
    }

    private void hideKeyboard(View view) {
        InputMethodManager manager = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (manager != null) manager.hideSoftInputFromWindow(view.getWindowToken(), 0);
    }
}
