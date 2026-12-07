import { ORDER_STATUS_META, PAYMENT_METHOD_LABEL, formatOrderDateTime } from "./orderDisplay";
import type { AdminOrderRecord } from "../types/adminOrders";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildOrderTextSummary(order: AdminOrderRecord): string {
  const lines: string[] = [
    "==========================================",
    "          AKSHAV HEALTHY CAFE             ",
    "        KITCHEN ORDER & RECEIPT           ",
    "==========================================",
    `Order Number : ${order.orderNumber}`,
    `Placed At    : ${formatOrderDateTime(order.placedAt)}`,
    `Status       : ${ORDER_STATUS_META[order.status]?.label ?? order.status}`,
    `Fulfillment  : ${order.fulfillmentType} (${order.deliveryDate} - ${order.deliverySlotLabel})`,
    "",
    "CUSTOMER DETAILS",
    "------------------------------------------",
    `Name   : ${order.customerName}`,
    `Phone  : ${order.customerPhone ?? "N/A"}`,
    `Email  : ${order.customerEmail}`,
  ];

  if (order.fulfillmentType === "PICKUP") {
    lines.push(`Pickup : ${order.pickupAddressSnapshot ?? "Akshav Healthy Cafe Cloud Kitchen"}`);
  } else if (order.deliveryAddressSnapshot) {
    const a = order.deliveryAddressSnapshot;
    lines.push(`Address (${a.label}): ${a.recipientName} (${a.contactPhone})`);
    lines.push(
      `  ${a.addressLine1}${a.addressLine2 ? `, ${a.addressLine2}` : ""}${
        a.landmark ? ` (Near ${a.landmark})` : ""
      }`
    );
    lines.push(`  ${a.city}, ${a.state} - ${a.pincode}`);
  }

  if (order.deliveryInstructions) {
    lines.push(`Customer Instructions: ${order.deliveryInstructions}`);
  }
  if (order.internalNotes) {
    lines.push(`Internal Prep Notes  : ${order.internalNotes}`);
  }

  lines.push("", "ITEMS", "------------------------------------------");
  for (const item of order.items) {
    lines.push(
      `${item.quantity}x ${item.productName}${
        item.variantLabel ? ` (${item.variantLabel})` : ""
      } [${item.dietType}] - INR ${item.lineTotal}`
    );
    if (item.addonsSnapshot.length > 0) {
      lines.push(
        `   + Add-ons: ${item.addonsSnapshot.map((a) => `${a.name} (INR ${a.price})`).join(", ")}`
      );
    }
  }

  lines.push(
    "",
    "BILLING & PAYMENT",
    "------------------------------------------",
    `Subtotal       : INR ${order.subtotal}`,
    ...(order.couponDiscount && order.couponDiscount > 0
      ? [`Coupon (${order.couponCode ?? "PROMO"}) : -INR ${order.couponDiscount}`]
      : []),
    `Delivery Fee   : INR ${order.deliveryFee}`,
    `Savings        : INR ${order.discountSavings}`,
    `Total Amount   : INR ${order.totalAmount}`,
    `Payment Method : ${PAYMENT_METHOD_LABEL[order.paymentMethod] ?? order.paymentMethod}`,
    `Payment Status : ${order.paymentStatus}`,
    "=========================================="
  );

  return lines.join("\n");
}

export function downloadOrderSummaryText(order: AdminOrderRecord): void {
  const content = buildOrderTextSummary(order);
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `order-${order.orderNumber}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function printOrderSheet(order: AdminOrderRecord): void {
  const addressHtml =
    order.fulfillmentType === "PICKUP"
      ? `<p><strong>Pickup Location:</strong> ${escapeHtml(
          order.pickupAddressSnapshot ?? "Akshav Healthy Cafe Cloud Kitchen"
        )}</p>`
      : order.deliveryAddressSnapshot
        ? `<p><strong>Delivery Address (${escapeHtml(order.deliveryAddressSnapshot.label)}):</strong><br/>
           ${escapeHtml(order.deliveryAddressSnapshot.recipientName)} (${escapeHtml(
             order.deliveryAddressSnapshot.contactPhone
           )})<br/>
           ${escapeHtml(order.deliveryAddressSnapshot.addressLine1)}${
             order.deliveryAddressSnapshot.addressLine2
               ? `, ${escapeHtml(order.deliveryAddressSnapshot.addressLine2)}`
               : ""
           }<br/>
           ${escapeHtml(order.deliveryAddressSnapshot.city)}, ${escapeHtml(
             order.deliveryAddressSnapshot.state
           )} - ${escapeHtml(order.deliveryAddressSnapshot.pincode)}</p>`
        : "";

  const itemsHtml = order.items
    .map(
      (item) => `
      <tr>
        <td>
          <strong>${escapeHtml(item.productName)}</strong>
          ${item.variantLabel ? `<div><small>Portion: ${escapeHtml(item.variantLabel)}</small></div>` : ""}
          ${
            item.addonsSnapshot.length > 0
              ? `<div><small>Add-ons: ${item.addonsSnapshot
                  .map((a) => escapeHtml(a.name))
                  .join(", ")}</small></div>`
              : ""
          }
        </td>
        <td style="text-align:center;">${item.quantity}</td>
        <td style="text-align:right;">₹${item.lineTotal}</td>
      </tr>`
    )
    .join("");

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Order ${escapeHtml(order.orderNumber)} - Akshav Healthy Cafe</title>
  <style>
    body { font-family: Arial, sans-serif; color: #1c241d; max-width: 720px; margin: 24px auto; padding: 16px; }
    h1 { margin: 0 0 4px; font-size: 20px; }
    .meta { font-size: 13px; color: #4b574d; margin-bottom: 16px; }
    .box { border: 1px solid #d5ddd6; border-radius: 8px; padding: 12px; margin-bottom: 14px; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
    th, td { border-bottom: 1px solid #e5ece6; padding: 8px 6px; text-align: left; vertical-align: top; }
    th { background: #f6f3ea; font-size: 12px; text-transform: uppercase; }
    .totals { margin-top: 12px; text-align: right; font-size: 14px; }
    .grand { font-size: 17px; font-weight: bold; margin-top: 4px; }
  </style>
</head>
<body>
  <h1>Akshav Healthy Cafe — Order Ticket</h1>
  <div class="meta">
    <strong>${escapeHtml(order.orderNumber)}</strong> · Placed ${escapeHtml(
      formatOrderDateTime(order.placedAt)
    )} · Status: <strong>${escapeHtml(order.status)}</strong>
  </div>
  <div class="box">
    <p><strong>Customer:</strong> ${escapeHtml(order.customerName)} · ${escapeHtml(
      order.customerPhone ?? "No phone"
    )} · ${escapeHtml(order.customerEmail)}</p>
    <p><strong>Slot:</strong> ${escapeHtml(order.deliveryDate)} · ${escapeHtml(
      order.deliverySlotLabel
    )}</p>
    ${addressHtml}
    ${
      order.deliveryInstructions
        ? `<p><strong>Customer Instructions:</strong> ${escapeHtml(order.deliveryInstructions)}</p>`
        : ""
    }
    ${
      order.internalNotes
        ? `<p><strong>Internal Kitchen Notes:</strong> ${escapeHtml(order.internalNotes)}</p>`
        : ""
    }
  </div>
  <table>
    <thead>
      <tr><th>Dish</th><th style="text-align:center;">Qty</th><th style="text-align:right;">Total</th></tr>
    </thead>
    <tbody>${itemsHtml}</tbody>
  </table>
  <div class="totals">
    <div>Subtotal: ₹${order.subtotal}</div>
    ${
      order.couponDiscount && order.couponDiscount > 0
        ? `<div>Promo Coupon (${escapeHtml(order.couponCode ?? "PROMO")}): -₹${order.couponDiscount}</div>`
        : ""
    }
    <div>Delivery Fee: ₹${order.deliveryFee}</div>
    <div class="grand">Total Payable: ₹${order.totalAmount}</div>
    <div>Payment: ${escapeHtml(order.paymentMethod)} (${escapeHtml(order.paymentStatus)})</div>
  </div>
</body>
</html>`;

  const printWin = window.open("", "_blank", "width=820,height=900");
  if (!printWin) {
    window.print();
    return;
  }
  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
  printWin.focus();
  printWin.print();
}
