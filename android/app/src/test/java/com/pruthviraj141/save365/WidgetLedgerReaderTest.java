package com.pruthviraj141.save365;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class WidgetLedgerReaderTest {
    @Test
    public void parsesEmptyAndMissingJsonSafely() {
        WidgetLedgerReader.Snapshot empty = WidgetLedgerReader.parseJson(null);
        assertTrue(empty.valid);
        assertEquals(0, empty.totalSaved);
        assertEquals(0, empty.completedCount);
        assertEquals(66795, empty.remainingAmount);
    }

    @Test
    public void parsesEntriesAndSettings() {
        String json = "{\"version\":1,\"entries\":{"
            + "\"50\":{\"savedAt\":\"2026-05-10T08:00:00Z\",\"localDate\":\"2026-05-10\"},"
            + "\"30\":{\"savedAt\":\"2026-05-11T08:00:00Z\",\"localDate\":\"2026-05-11\"},"
            + "\"999\":{\"savedAt\":\"2026-05-11T08:00:00Z\",\"localDate\":\"2026-05-11\"}"
            + "},\"settings\":{\"theme\":\"dark\",\"hideWidgetTotal\":true}}";
        WidgetLedgerReader.Snapshot snap = WidgetLedgerReader.parseJson(json);
        assertTrue(snap.valid);
        assertEquals(80, snap.totalSaved);
        assertEquals(2, snap.completedCount);
        assertEquals(66715, snap.remainingAmount);
        assertTrue(snap.hideWidgetTotal);
        assertEquals("dark", snap.theme);
    }

    @Test
    public void rejectsUnknownVersion() {
        WidgetLedgerReader.Snapshot snap = WidgetLedgerReader.parseJson("{\"version\":2,\"entries\":{}}");
        assertFalse(snap.valid);
    }

    @Test
    public void formatsIndianRupees() {
        assertEquals("₹0", WidgetLedgerReader.formatINR(0));
        assertEquals("₹66,795", WidgetLedgerReader.formatINR(66795));
    }
}

