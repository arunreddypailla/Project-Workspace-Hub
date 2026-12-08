package org.companion.android;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class CompanionData {
    private static final String PREFERENCES = "companion.android";
    private final SharedPreferences preferences;

    CompanionData(Context context) {
        preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
    }

    JSONArray getGoals() {
        return getArray("goals");
    }

    JSONArray getMessages() {
        return getArray("messages");
    }

    void saveGoals(JSONArray goals) {
        saveArray("goals", goals);
    }

    void saveMessages(JSONArray messages) {
        saveArray("messages", messages);
    }

    String getServerUrl() {
        return preferences.getString("serverUrl", "http://localhost:8080");
    }

    void setServerUrl(String url) {
        preferences.edit().putString("serverUrl", url).apply();
    }

    private JSONArray getArray(String key) {
        try {
            return new JSONArray(preferences.getString(key, "[]"));
        } catch (JSONException exception) {
            return new JSONArray();
        }
    }

    private void saveArray(String key, JSONArray value) {
        preferences.edit().putString(key, value.toString()).apply();
    }

    static JSONObject newGoal(String title) throws JSONException {
        return new JSONObject()
                .put("id", java.util.UUID.randomUUID().toString())
                .put("title", title)
                .put("nextStep", "")
                .put("createdAt", System.currentTimeMillis())
                .put("checkInCount", 0)
                .put("lastCheckInAt", JSONObject.NULL)
                .put("lastCheckInNote", "");
    }

    static JSONObject newMessage(String role, String content) throws JSONException {
        return new JSONObject()
                .put("id", java.util.UUID.randomUUID().toString())
                .put("role", role)
                .put("content", content)
                .put("createdAt", System.currentTimeMillis());
    }
}
