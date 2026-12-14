import { NextRequest, NextResponse } from 'next/server';
import { Order, OrderStatus } from '@/types';
import {
  generateUUID,
  generateToken,
  formatPhoneNumber,
  validateOrderForm,
} from '@/lib/utils';
import { createOrder, debitCoins, hasOtherOrder } from '@/lib/db';
import { deleteOrder } from '@/lib/payment-db';
import { getSession } from '@/lib/auth';
import { priceOrderFromCatalog } from '@/lib/order-pricing';
import { resolveReferralForOrder } from '@/lib/referral';
import { notifyStaffOfNewOrder } from '@/lib/order-notifications';
import { logger } from '@/lib/logger';
import { readSiteDetails } from '@/lib/service-area';

/**
 * POST /api/orders
 *
 * Create a new order with customer details and cart items.
 * Generates unique status and update tokens for order tracking/management.
 *
 * SECURITY: updateToken is NOT returned to the client - it is only for
 * agents who access orders through the agent dashboard directly.
 */
export async function POST(request: NextRequest) {
  const start = Date.now();
  logger.info('API', 'POST /api/orders - incoming order request');
  try {
    const body = await request.json();

    // Validate order form data
    const validationError = validateOrderForm(body);
    if (validationError) {
      logger.warn('API', 'POST /api/orders - validation failed', { reason: validationError });
      logger.api('POST', '/api/orders', 400, Date.now() - start);
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    const { items, total, coinsToRedeem } = body;

    // Attribute the order to the logged-in user via the verified session cookie
    // (never the request body - IDOR fix, consistent with C3). Guests get an
    // unattributed order (user_id NULL) and can't redeem coins.
    const session = await getSession();

    // Recompute line items and totals from the trusted catalog (H1). Client
    // item prices / subtotal / convenienceFee / total are never trusted; the
    // client total is only used to detect (and reject) a tampered/stale cart.
    const pricing = await priceOrderFromCatalog(
      items,
      typeof total === 'number' ? total : undefined,
      session?.userId,
      typeof coinsToRedeem === 'number' ? coinsToRedeem : undefined,
    );
    if (!pricing.ok) {
      logger.warn('API', 'POST /api/orders - pricing rejected', { reason: pricing.error });
      logger.api('POST', '/api/orders', pricing.status, Date.now() - start);
      return NextResponse.json({ error: pricing.error }, { status: pricing.status });
    }
    const {
      items: pricedItems, subtotal, convenienceFee, discount, firstOrderCashbackEligible,
      total: serverTotal, coinsRedeemed,
    } = pricing.priced;

    // Optional friend's referral code - recorded on the order for an admin to
    // pay the referrer once it's delivered. Doesn't affect the price.
    const referral = await resolveReferralForOrder(body.referralCode, session?.userId);
    if (!referral.ok) {
      logger.warn('API', 'POST /api/orders - referral code rejected', { reason: referral.error });
      logger.api('POST', '/api/orders', 400, Date.now() - start);
      return NextResponse.json({ error: referral.error }, { status: 400 });
    }

    // Generate tokens and IDs
    const orderId = generateUUID();
    const statusToken = generateToken();
    const updateToken = generateToken();

    // Build order object
    const order: Order = {
      id: orderId,
      createdAt: new Date().toISOString(),
      customerName: body.customerName.trim(),
      customerPhone: formatPhoneNumber(body.customerPhone),
      siteAddress: body.siteAddress.trim(),
      landmark: body.landmark?.trim() || undefined,
      deliveryType: body.deliveryType,
      scheduledTime: body.scheduledTime || undefined,
      items: pricedItems,
      subtotal,
      convenienceFee,
      discount,
      firstOrderCashbackEligible,
      total: serverTotal,
      paymentMethod: 'cod',
      status: 'received' as OrderStatus,
      statusToken,
      updateToken,
      userId: session?.userId,
      referralCode: referral.code,
      referrerUserId: referral.referrerId,
      ...readSiteDetails(body),
    };

    // Save to Neon database
    const success = await createOrder(order);

    if (!success) {
      logger.error('API', 'POST /api/orders - DB write failed', { orderId });
      logger.api('POST', '/api/orders', 502, Date.now() - start);
      return NextResponse.json(
        { error: 'We could not place the order right now. Please try again.' },
        { status: 502 }
      );
    }

    // The first-order cashback eligibility and coin balance were checked at pricing time;
    // re-check now that the order is saved so two checkouts sent together
    // can't both use them. The order is removed if either was already taken.
    // (Debit needs the saved order - coin_transactions.order_id is a FK.)
    const rejectOrder = async (reason: string, error: string) => {
      await deleteOrder(orderId);
      logger.warn('API', `POST /api/orders - rejected after save: ${reason}`, { orderId, userId: session?.userId });
      logger.api('POST', '/api/orders', 409, Date.now() - start);
      return NextResponse.json({ error }, { status: 409 });
    };
    if (session?.userId && firstOrderCashbackEligible && (await hasOtherOrder(session.userId, orderId))) {
      return rejectOrder('first-order cashback already claimed', 'The first-order offer has already been used. Please review your cart and try again.');
    }
    if (session?.userId && coinsRedeemed > 0 && !(await debitCoins(session.userId, coinsRedeemed, orderId))) {
      return rejectOrder('coin debit failed', 'Your coin balance has changed. Please review your cart and try again.');
    }

    logger.info('Orders', 'Order created', { orderId, itemCount: order.items.length, total: order.total, deliveryType: order.deliveryType });

    // Best-effort staff alert (Telegram + email) - never blocks/fails the order response.
    await notifyStaffOfNewOrder(order);

    logger.api('POST', '/api/orders', 201, Date.now() - start);

    // SECURITY: Return only statusToken - updateToken is intentionally omitted
    // so the customer's browser never holds agent-level access.
    return NextResponse.json(
      {
        success: true,
        orderId: order.id,
        statusToken: order.statusToken,
        status: order.status,
      },
      { status: 201 }
    );
  } catch (error) {
    logger.error('API', 'POST /api/orders - unhandled error', { error: error instanceof Error ? error.message : String(error) });
    logger.api('POST', '/api/orders', 500, Date.now() - start);
    return NextResponse.json({ error: 'Something went wrong on our end. Please try again in a few moments.' }, { status: 500 });
  }
}
