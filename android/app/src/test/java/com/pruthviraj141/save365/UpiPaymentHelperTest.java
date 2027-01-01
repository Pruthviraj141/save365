package com.pruthviraj141.save365;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class UpiPaymentHelperTest {
    @Test
    public void validatesLegitimateVpasAndRejectsMalformed() {
        assertEquals("alice.smith-01@okaxis", UpiPaymentHelper.validateVpa("  alice.smith-01@okaxis  "));
        assertEquals("9876543210@ybl", UpiPaymentHelper.validateVpa("9876543210@ybl"));
        assertNull(UpiPaymentHelper.validateVpa(""));
        assertNull(UpiPaymentHelper.validateVpa("a@b@c"));
        assertNull(UpiPaymentHelper.validateVpa("evil?am=1@okaxis"));
        assertNull(UpiPaymentHelper.validateVpa("bad space@okaxis"));
        assertNull(UpiPaymentHelper.validateVpa("@missinglocal"));
        assertNull(UpiPaymentHelper.validateVpa("missinghandle@"));
        assertNull(UpiPaymentHelper.validateVpa("x@a"));
    }

    @Test
    public void formatsGridAmountsStrictlyWithTwoDecimals() {
        assertEquals("20.00", UpiPaymentHelper.formatAmount(20));
        assertEquals("100.00", UpiPaymentHelper.formatAmount(100));
        assertEquals("2000.00", UpiPaymentHelper.formatAmount(2000));
        assertNull(UpiPaymentHelper.formatAmount(0));
        assertNull(UpiPaymentHelper.formatAmount(1));
        assertNull(UpiPaymentHelper.formatAmount(30));
        assertNull(UpiPaymentHelper.formatAmount(365));
        assertNull(UpiPaymentHelper.formatAmount(-20));
        assertNull(UpiPaymentHelper.formatAmount(2020));
    }

    @Test
    public void validatesPackageNamesLabelsAndPngHeader() {
        assertTrue(UpiPaymentHelper.isValidPackageName("net.one97.paytm"));
        assertTrue(UpiPaymentHelper.isValidPackageName("com.google.android.apps.nbu.paisa.user"));
        assertFalse(UpiPaymentHelper.isValidPackageName("not a package"));
        assertFalse(UpiPaymentHelper.isValidPackageName("singleword"));
        assertEquals("Main Savings Jar", UpiPaymentHelper.sanitizeLabel("  Main\nSavings   Jar  "));

        byte[] validPng = new byte[] {
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00
        };
        assertTrue(UpiPaymentHelper.isValidPngBytes(validPng));
        assertFalse(UpiPaymentHelper.isValidPngBytes(new byte[] { 0x01, 0x02, 0x03 }));
        assertFalse(UpiPaymentHelper.isValidPngBytes(null));
    }
}
