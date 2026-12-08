package org.companion.android;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

final class CompanionApi {
    private CompanionApi() {
    }

    static String reply(String baseUrl, String message, JSONArray savedMessages, JSONArray goals)
            throws Exception {
        String normalizedBase = baseUrl.trim().replaceAll("/+$", "");
        URL url = new URL(normalizedBase + "/api/chat");
        JSONObject body = new JSONObject();
        body.put("message", message);

        JSONArray history = new JSONArray();
        for (int i = Math.max(0, savedMessages.length() - 12); i < savedMessages.length(); i++) {
            JSONObject item = savedMessages.getJSONObject(i);
            if ("user".equals(item.optString("role")) || "assistant".equals(item.optString("role"))) {
                history.put(new JSONObject()
                        .put("role", item.getString("role"))
                        .put("content", item.getString("content")));
            }
        }
        body.put("history", history);

        JSONArray activeGoals = new JSONArray();
        for (int i = 0; i < Math.min(goals.length(), 20); i++) {
            JSONObject goal = goals.getJSONObject(i);
            String context = goal.optString("title");
            if (!goal.optString("nextStep").isEmpty()) {
                context += " — next step: " + goal.optString("nextStep");
            }
            if (!goal.optString("lastCheckInNote").isEmpty()) {
                context += " — last check-in: " + goal.optString("lastCheckInNote");
            }
            activeGoals.put(context);
        }
        body.put("activeGoals", activeGoals);

        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setRequestMethod("POST");
        connection.setConnectTimeout(10_000);
        connection.setReadTimeout(120_000);
        connection.setDoOutput(true);
        connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        try {
            byte[] request = body.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream output = connection.getOutputStream()) {
                output.write(request);
            }

            int status = connection.getResponseCode();
            InputStream responseStream = status >= 200 && status < 300
                    ? connection.getInputStream()
                    : connection.getErrorStream();
            String response = readFully(responseStream);
            JSONObject result = new JSONObject(response);
            if (status < 200 || status >= 300) {
                throw new IllegalStateException(result.optString(
                        "detail", "Companion server returned HTTP " + status + "."));
            }
            String reply = result.optString("reply");
            if (reply.trim().isEmpty()) {
                throw new JSONException("Companion server returned an empty reply.");
            }
            return reply;
        } finally {
            connection.disconnect();
        }
    }

    private static String readFully(InputStream stream) throws Exception {
        if (stream == null) return "";
        StringBuilder text = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) text.append(line);
        }
        return text.toString();
    }
}
