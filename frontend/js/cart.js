"use strict";

(async () => {
  const body = document.querySelector(".basket__body");
  const empty = document.querySelector(".empty");
  const list = document.querySelector(".lines__list");
  let lines;

  async function change(next) {
    body.inert = true;
    try {
      await saveCart(next);
      lines = await loadBasket();
    } catch (error) {
      showBasketError(error);
    } finally {
      body.inert = false;
      render();
    }
  }

  function render() {
    list.replaceChildren();
    for (const line of lines) {
      const card = createLine(line);
      const minus = card.querySelector(".stepper__minus");
      const plus = card.querySelector(".stepper__plus");
      const select = card.querySelector(".line__size");
      const remove = card.querySelector(".line__remove");
      const update = (patch) => change(lines.map((item) => item === line ? { ...line, ...patch } : item));
      for (const size of line.product.sizes) {
        if (line.product.stock[size]) select.add(new Option(size, size));
      }
      select.value = line.size;
      select.setAttribute("aria-label", "Размер — " + line.product.name);
      select.addEventListener("change", () => update({ size: select.value }));
      minus.disabled = line.qty <= 1;
      plus.disabled = line.qty >= Math.min(MAX_QTY, line.product.stock[line.size]);
      minus.addEventListener("click", () => update({ qty: line.qty - 1 }));
      plus.addEventListener("click", () => update({ qty: line.qty + 1 }));
      remove.addEventListener("click", () => change(lines.filter((other) => other !== line)));
      remove.setAttribute("aria-label", "Удалить — " + line.product.name);
      list.append(card);
      makeDropdown(select);
    }
    showTotals(lines);
    body.hidden = lines.length === 0;
    empty.hidden = lines.length > 0;
    const notice = document.getElementById("basket-error");
    if (!empty.hidden && !notice.hidden) empty.querySelector("h2").after(notice);
    else body.before(notice);
    updatePrices();
  }

  try {
    lines = await loadBasket();
    render();
  } catch (error) {
    showBasketError(error);
  }
})();
