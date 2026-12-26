"use strict";

(async () => {
  const number = new URLSearchParams(location.search).get("order");
  if (/^[1-9][0-9]{0,18}$/.test(number || "")) {
    try {
      const order = await api("/api/orders/" + number);
      if (order.status !== "cancelled") {
        document.getElementById("number").textContent = order.id;
        document.querySelector("main").hidden = false;
        return;
      }
    } catch (error) {
      if (![401, 404].includes(error.status)) {
        const main = document.querySelector("main");
        showLoadError(main, error);
        main.hidden = false;
        return;
      }
    }
  }
  location.replace("account.html#orders");
})();
