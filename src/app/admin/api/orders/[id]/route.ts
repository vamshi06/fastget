import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { adminDeleteOrder, getOrderById, updateFirstOrderCashback } from '@/lib/db';
import { logger } from '@/lib/logger';
import { FIRST_ORDER_CASHBACK_MAX_RUPEES } from '@/lib/order-pricing';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

/**
 * PATCH /admin/api/orders/[id]
 *
 * Admin-only: set the cashback amount for an eligible first order.
 */
export async function PATCH(request: NextRequest, ctx: Ctx) {
  const auth = await requireRole('admin');
  if ('response' in auth) return auth.response;
  const start = Date.now();

  try {
    const { id } = await ctx.params;
    const body = await request.json();
    const amount = body?.firstOrderCashback;
    if (!Number.isInteger(amount) || amount < 0 || amount > FIRST_ORDER_CASHBACK_MAX_RUPEES) {
      logger.api('PATCH', '/admin/api/orders/[id]', 400, Date.now() - start);
      return NextResponse.json(
        { success: false, error: `Cashback must be a whole amount from ₹0 to ₹${FIRST_ORDER_CASHBACK_MAX_RUPEES}.` },
        { status: 400 },
      );
    }

    const order = await getOrderById(id);
    if (!order) {
      logger.api('PATCH', '/admin/api/orders/[id]', 404, Date.now() - start);
      return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 });
    }
    if (!order.firstOrderCashbackEligible) {
      logger.api('PATCH', '/admin/api/orders/[id]', 409, Date.now() - start);
      return NextResponse.json({ success: false, error: 'This order is not eligible for first-order cashback.' }, { status: 409 });
    }

    if (!(await updateFirstOrderCashback(id, amount))) {
      logger.api('PATCH', '/admin/api/orders/[id]', 500, Date.now() - start);
      return NextResponse.json({ success: false, error: 'Failed to save cashback. Please try again.' }, { status: 500 });
    }

    logger.info('API', 'Admin assigned first-order cashback', { orderId: id, amount, adminUserId: auth.session.userId });
    logger.api('PATCH', '/admin/api/orders/[id]', 200, Date.now() - start);
    return NextResponse.json({ success: true, firstOrderCashback: amount });
  } catch (error) {
    logger.error('API', 'PATCH /admin/api/orders/[id] - unhandled error', {
      error: error instanceof Error ? error.message : String(error),
    });
    logger.api('PATCH', '/admin/api/orders/[id]', 500, Date.now() - start);
    return NextResponse.json({ success: false, error: 'Something went wrong on our end. Please try again in a few moments.' }, { status: 500 });
  }
}

/**
 * DELETE /admin/api/orders/[id]
 *
 * Admin-only: permanently removes a CANCELLED order. Live and delivered orders
 * are refused (409) - cancel first. Associated product reviews and delivery
 * feedback cascade-delete with it.
 */
export async function DELETE(_request: NextRequest, ctx: Ctx) {
  const auth = await requireRole('admin');
  if ('response' in auth) return auth.response;
  const start = Date.now();

  try {
    const { id } = await ctx.params;
    const result = await adminDeleteOrder(id);
    if (result === 'not_found') {
      logger.api('DELETE', '/admin/api/orders/[id]', 404, Date.now() - start);
      return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 });
    }
    if (result === 'not_cancelled') {
      logger.api('DELETE', '/admin/api/orders/[id]', 409, Date.now() - start);
      return NextResponse.json(
        { success: false, error: 'Only cancelled orders can be deleted. Cancel the order first.' },
        { status: 409 },
      );
    }
    if (result === 'error') {
      logger.api('DELETE', '/admin/api/orders/[id]', 500, Date.now() - start);
      return NextResponse.json({ success: false, error: 'Failed to delete the order. Please try again.' }, { status: 500 });
    }

    logger.info('API', 'Admin deleted order', { orderId: id, adminUserId: auth.session.userId });
    logger.api('DELETE', '/admin/api/orders/[id]', 200, Date.now() - start);
    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('API', 'DELETE /admin/api/orders/[id] - unhandled error', {
      error: error instanceof Error ? error.message : String(error),
    });
    logger.api('DELETE', '/admin/api/orders/[id]', 500, Date.now() - start);
    return NextResponse.json({ success: false, error: 'Something went wrong on our end. Please try again in a few moments.' }, { status: 500 });
  }
}
