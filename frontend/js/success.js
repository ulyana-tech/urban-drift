"use strict";

const orderNumber = new URLSearchParams(location.search).get("order");
if (/^\d+$/.test(orderNumber || "")) {
  document.getElementById("number").textContent = orderNumber;
} else {
  location.replace("account.html#orders");
}
