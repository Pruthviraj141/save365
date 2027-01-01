package com.pruthviraj141.save365;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Iterator;
import org.json.JSONObject;

public final class WidgetLedgerReader {
    public static final String PREFERENCES_GROUP = "Save365";
    public static final String LEDGER_KEY = "ledger.v1";
    public static final int TARGET_AMOUNT = 101000;
    public static final int TOTAL_BLOCKS = 100;
    public static final int MIN_AMOUNT = 20;
    public static final int MAX_AMOUNT = 2000;
    public static final int STEP_AMOUNT = 20;

    public static final class Snapshot {
        public final int totalSaved;
        public final int completedCount;
        public final int remainingAmount;
        public final boolean hideWidgetTotal;
        public final String theme;
        public final boolean valid;

        public Snapshot(
            int totalSaved,
            int completedCount,
            int remainingAmount,
            boolean hideWidgetTotal,
            String theme,
            boolean valid
        ) {
            this.totalSaved = totalSaved;
            this.completedCount = completedCount;
            this.remainingAmount = remainingAmount;
            this.hideWidgetTotal = hideWidgetTotal;
            this.theme = theme;
            this.valid = valid;
        }
    }

    private WidgetLedgerReader() {}

    public static Snapshot read(Context context) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(
                PREFERENCES_GROUP,
                Context.MODE_PRIVATE
            );
            String raw = prefs.getString(LEDGER_KEY, null);
            return parseJson(raw);
        } catch (Exception ignored) {
            return new Snapshot(0, 0, TARGET_AMOUNT, false, "system", false);
        }
    }

    public static Snapshot parseJson(String raw) {
        if (raw == null || raw.isEmpty()) {
            return new Snapshot(0, 0, TARGET_AMOUNT, false, "system", true);
        }
        try {
            JSONObject root = new JSONObject(raw);
            if (root.optInt("version", -1) != 1) {
                return new Snapshot(0, 0, TARGET_AMOUNT, false, "system", false);
            }
            JSONObject entries = root.optJSONObject("entries");
            int total = 0;
            int count = 0;
            if (entries != null) {
                Iterator<String> keys = entries.keys();
                while (keys.hasNext()) {
                    String key = keys.next();
                    int amount = parseCanonicalAmount(key);
                    if (amount > 0 && entries.optJSONObject(key) != null) {
                        total += amount;
                        count += 1;
                    }
                }
            }
            JSONObject settings = root.optJSONObject("settings");
            boolean hideTotal = settings != null && settings.optBoolean("hideWidgetTotal", false);
            String theme = settings != null ? settings.optString("theme", "system") : "system";
            int remaining = Math.max(0, TARGET_AMOUNT - total);
            return new Snapshot(total, count, remaining, hideTotal, theme, true);
        } catch (Exception ignored) {
            return new Snapshot(0, 0, TARGET_AMOUNT, false, "system", false);
        }
    }

    public static int parseCanonicalAmount(String key) {
        if (key == null || key.isEmpty() || key.length() > 4) return -1;
        if (key.charAt(0) < '1' || key.charAt(0) > '9') return -1;
        for (int i = 1; i < key.length(); i++) {
            char c = key.charAt(i);
            if (c < '0' || c > '9') return -1;
        }
        int val = Integer.parseInt(key);
        return (val >= MIN_AMOUNT && val <= MAX_AMOUNT && val % STEP_AMOUNT == 0) ? val : -1;
    }

    public static String formatINR(int amount) {
        if (amount < 0) return "-₹" + formatIndianDigits(-amount);
        return "₹" + formatIndianDigits(amount);
    }

    private static String formatIndianDigits(int value) {
        String digits = Integer.toString(value);
        int len = digits.length();
        if (len <= 3) return digits;
        StringBuilder sb = new StringBuilder(len + (len - 1) / 2);
        int lead = len - 3;
        int firstGroup = lead % 2 == 0 ? 2 : 1;
        sb.append(digits, 0, firstGroup);
        for (int i = firstGroup; i < lead; i += 2) {
            sb.append(',').append(digits, i, i + 2);
        }
        sb.append(',').append(digits, lead, len);
        return sb.toString();
    }
}

