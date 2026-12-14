import { NextRequest, NextResponse } from 'next/server';
import { createRazorpayOrder } from '@/lib/razorpay';
import { createOrderToken } from '@/lib/order-token';
import { formatPhoneNumber, validateOrderForm } from '@/lib/utils';
import { getSession } from '@/lib/auth';
import { priceOrderFromCatalog } from '@/lib/order-pricing';
import { resolveReferralForOrder } from '@/lib/referral';
import { logger } from '@/lib/logger';
import { readSiteDetails } from '@/lib/service-area';

/**
 * POST /api/payment/create-order
 *
 * Validates the order form, reprices from the trusted catalog (H1), creates a
 * Razorpay order, then returns an HMAC-signed `orderToken` that encapsulates the
 * validated order data.  No DB record is written here - the order is only
 * persisted in `verify-payment` after Razorpay confirms a successful capture.
 *
 * Body: { ...orderFormData, items, total?, currency? }
 *
 * Response: { razorpayOrderId, amount (paise), currency, orderToken }
 */
export async function POST(request: NextRequest) {
  const start = Date.now();
  logger.info('Payment', 'POST /api/payment/create-order');

  try {
    const body = await request.json();
    const { currency = 'INR', items, total, coinsToRedeem, referralCode, ...formFields } = body;

    // Only INR is supported; reject anything else before it reaches Razorpay.
    if (currency !== 'INR') {
      logger.warn('Payment', 'create-order - unsupported currency', { currency: String(currency).slice(0, 16) });
      logger.api('POST', '/api/payment/create-order', 400, Date.now() - start);
      return NextResponse.json({ error: 'Only INR payments are supported.' }, { status: 400 });
    }

    // Re-use the same form validation as the COD orders flow
    const validationError = validateOrderForm(formFields);
    if (validationError) {
      logger.warn('Payment', 'create-order - validation failed', { reason: validationError });
      logger.api('POST', '/api/payment/create-order', 400, Date.now() - start);
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    const session = await getSession();

    const pricing = await priceOrderFromCatalog(
      items,
      typeof total === 'number' ? total : undefined,
      session?.userId,
      typeof coinsToRedeem === 'number' ? coinsToRedeem : undefined,
    );
    if (!pricing.ok) {
      logger.warn('Payment', 'create-order - pricing rejected', { reason: pricing.error });
      logger.api('POST', '/api/payment/create-order', pricing.status, Date.now() - start);
      return NextResponse.json({ error: pricing.error }, { status: pricing.status });
    }
    const {
      items: pricedItems, subtotal, convenienceFee, discount, firstOrderCashbackEligible,
      total: serverTotal, coinsRedeemed,
    } = pricing.priced;

    // Validated here, before the customer pays - verify-payment trusts the signed token.
    const referral = await resolveReferralForOrder(referralCode, session?.userId);
    if (!referral.ok) {
      logger.warn('Payment', 'create-order - referral code rejected', { reason: referral.error });
      logger.api('POST', '/api/payment/create-order', 400, Date.now() - start);
      return NextResponse.json({ error: referral.error }, { status: 400 });
    }

    // Razorpay can't process a zero-amount payment - an order fully covered by
    // coins has nothing left to pay online, so it must go through COD instead.
    if (serverTotal <= 0) {
      logger.api('POST', '/api/payment/create-order', 400, Date.now() - start);
      return NextResponse.json(
        { error: 'Your order is fully covered by coins. Please select Cash on Delivery to place it.' },
        { status: 400 },
      );
    }

    let razorpayOrder;
    try {
      razorpayOrder = await createRazorpayOrder(serverTotal, currency);
    } catch (err) {
      logger.error('Payment', 'Razorpay order creation failed', {
        error: err instanceof Error ? err.message : JSON.stringify(err),
      });
      logger.api('POST', '/api/payment/create-order', 502, Date.now() - start);
      return NextResponse.json(
        { error: 'Payment gateway unavailable. Please try again.' },
        { status: 502 }
      );
    }

    const orderToken = createOrderToken({
      razorpayOrderId: razorpayOrder.id,
      customerName: formFields.customerName.trim(),
      customerPhone: formatPhoneNumber(formFields.customerPhone),
      siteAddress: formFields.siteAddress.trim(),
      landmark: formFields.landmark?.trim() || undefined,
      deliveryType: formFields.deliveryType,
      scheduledTime: formFields.scheduledTime || undefined,
      items: pricedItems,
      subtotal,
      convenienceFee,
      discount,
      firstOrderCashbackEligible,
      total: serverTotal,
      userId: session?.userId,
      coinsRedeemed,
      referralCode: referral.code,
      referrerUserId: referral.referrerId,
      ...readSiteDetails(formFields),
    });

    logger.info('Payment', 'Razorpay order created', {
      razorpayOrderId: razorpayOrder.id,
      amountPaise: razorpayOrder.amount,
    });
    logger.api('POST', '/api/payment/create-order', 200, Date.now() - start);

    return NextResponse.json({
      razorpayOrderId: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      orderToken,
    });
  } catch (error) {
    logger.error('Payment', 'create-order - unhandled error', {
      error: error instanceof Error ? error.message : String(error),
    });
    logger.api('POST', '/api/payment/create-order', 500, Date.now() - start);
    return NextResponse.json({ error: 'Something went wrong on our end. Please try again in a few moments.' }, { status: 500 });
  }
}
