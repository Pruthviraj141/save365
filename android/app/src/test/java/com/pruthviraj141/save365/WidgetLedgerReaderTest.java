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
        assertEquals(101000, empty.remainingAmount);
    }

    @Test
    public void parsesEntriesAndSettings() {
        String json = "{\"version\":1,\"entries\":{"
            + "\"100\":{\"savedAt\":\"2026-05-10T08:00:00Z\",\"localDate\":\"2026-05-10\"},"
            + "\"2000\":{\"savedAt\":\"2026-05-11T08:00:00Z\",\"localDate\":\"2026-05-11\"},"
            + "\"30\":{\"savedAt\":\"2026-05-11T08:00:00Z\",\"localDate\":\"2026-05-11\"},"
            + "\"2020\":{\"savedAt\":\"2026-05-11T08:00:00Z\",\"localDate\":\"2026-05-11\"}"
            + "},\"settings\":{\"theme\":\"light\",\"hideWidgetTotal\":true}}";
        WidgetLedgerReader.Snapshot snap = WidgetLedgerReader.parseJson(json);
        assertTrue(snap.valid);
        assertEquals(2100, snap.totalSaved);
        assertEquals(2, snap.completedCount);
        assertEquals(98900, snap.remainingAmount);
        assertTrue(snap.hideWidgetTotal);
        assertEquals("light", snap.theme);
    }

    @Test
    public void rejectsUnknownVersion() {
        WidgetLedgerReader.Snapshot snap = WidgetLedgerReader.parseJson("{\"version\":2,\"entries\":{}}");
        assertFalse(snap.valid);
    }

    @Test
    public void formatsIndianRupees() {
        assertEquals("₹0", WidgetLedgerReader.formatINR(0));
        assertEquals("₹1,01,000", WidgetLedgerReader.formatINR(101000));
    }
}

