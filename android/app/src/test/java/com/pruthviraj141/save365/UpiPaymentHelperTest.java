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
    }

    @Test
    public void formatsGridAmountsStrictlyWithTwoDecimals() {
        assertEquals("1.00", UpiPaymentHelper.formatAmount(1));
        assertEquals("50.00", UpiPaymentHelper.formatAmount(50));
        assertEquals("365.00", UpiPaymentHelper.formatAmount(365));
        assertNull(UpiPaymentHelper.formatAmount(0));
        assertNull(UpiPaymentHelper.formatAmount(-5));
        assertNull(UpiPaymentHelper.formatAmount(366));
    }

    @Test
    public void validatesPackageNamesAndSanitizesLabels() {
        assertTrue(UpiPaymentHelper.isValidPackageName("com.google.android.apps.nbu.paisa.user"));
        assertFalse(UpiPaymentHelper.isValidPackageName("not a package"));
        assertFalse(UpiPaymentHelper.isValidPackageName("singleword"));
        assertEquals("Main Savings Jar", UpiPaymentHelper.sanitizeLabel("  Main\nSavings   Jar  "));
    }
}
