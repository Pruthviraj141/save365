package com.pruthviraj141.save365;

import android.net.Uri;
import java.util.Locale;
import java.util.regex.Pattern;

public final class UpiPaymentHelper {
    public static final int MIN_AMOUNT = 20;
    public static final int MAX_AMOUNT = 2000;
    public static final int STEP_AMOUNT = 20;
    public static final int MAX_VPA_LENGTH = 100;
    public static final int MAX_LABEL_LENGTH = 60;
    public static final int MAX_QR_BYTES = 3 * 1024 * 1024;

    private static final byte[] PNG_MAGIC = new byte[] {
        (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A
    };

    private static final Pattern LOCAL_PART_RE = Pattern.compile("^[A-Za-z0-9._-]{1,64}$");
    private static final Pattern HANDLE_PART_RE = Pattern.compile(
        "^[A-Za-z0-9][A-Za-z0-9.-]{0,38}[A-Za-z0-9]$"
    );
    private static final Pattern PACKAGE_NAME_RE = Pattern.compile(
        "^[a-zA-Z][a-zA-Z0-9_]*(\\.[a-zA-Z][a-zA-Z0-9_]*)+$"
    );
    private static final Pattern FORBIDDEN_CHARS_RE = Pattern.compile(
        "[\\s\\u0000-\\u001F\\u007F?#&=/\\\\:;,<>\"'`%]"
    );

    private UpiPaymentHelper() {}

    public static String validateVpa(String raw) {
        if (raw == null) return null;
        String trimmed = raw.trim();
        if (trimmed.isEmpty() || trimmed.length() > MAX_VPA_LENGTH) return null;
        if (FORBIDDEN_CHARS_RE.matcher(trimmed).find()) return null;

        int at = trimmed.indexOf('@');
        if (at <= 0 || trimmed.indexOf('@', at + 1) != -1) return null;

        String local = trimmed.substring(0, at);
        String handle = trimmed.substring(at + 1);
        if (local.isEmpty() || handle.isEmpty()) return null;
        if (!LOCAL_PART_RE.matcher(local).matches()) return null;
        if (!HANDLE_PART_RE.matcher(handle).matches()) return null;
        return trimmed;
    }

    public static String formatAmount(int amount) {
        if (amount < MIN_AMOUNT || amount > MAX_AMOUNT || amount % STEP_AMOUNT != 0) return null;
        return String.format(Locale.ROOT, "%d.00", amount);
    }

    public static String sanitizeLabel(String raw) {
        if (raw == null) return "";
        StringBuilder sb = new StringBuilder(Math.min(raw.length(), MAX_LABEL_LENGTH));
        boolean lastSpace = true;
        for (int i = 0; i < raw.length() && sb.length() < MAX_LABEL_LENGTH; i++) {
            char c = raw.charAt(i);
            boolean space = (c <= 0x1F || c == 0x7F || Character.isWhitespace(c));
            if (space) {
                if (!lastSpace) {
                    sb.append(' ');
                    lastSpace = true;
                }
            } else {
                sb.append(c);
                lastSpace = false;
            }
        }
        return sb.toString().trim();
    }

    public static boolean isValidPackageName(String pkg) {
        return pkg != null && pkg.length() <= 150 && PACKAGE_NAME_RE.matcher(pkg).matches();
    }

    /**
     * Checks PNG magic header and max size cap before writing untrusted bytes.
     */
    public static boolean isValidPngBytes(byte[] bytes) {
        if (bytes == null || bytes.length < PNG_MAGIC.length || bytes.length > MAX_QR_BYTES) {
            return false;
        }
        for (int i = 0; i < PNG_MAGIC.length; i++) {
            if (bytes[i] != PNG_MAGIC[i]) return false;
        }
        return true;
    }

    /**
     * Builds the minimal personal UPI URI containing ONLY pa, am, and cu=INR.
     * Omits pn and tn to minimize false unverified-merchant / spam alerts.
     */
    public static Uri buildMinimalUpiUri(String rawVpa, int amount) {
        String validVpa = validateVpa(rawVpa);
        String formattedAmount = formatAmount(amount);
        if (validVpa == null || formattedAmount == null) return null;

        return new Uri.Builder()
            .scheme("upi")
            .authority("pay")
            .appendQueryParameter("pa", validVpa)
            .appendQueryParameter("am", formattedAmount)
            .appendQueryParameter("cu", "INR")
            .build();
    }
}
