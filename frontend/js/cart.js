"use strict";

(async () => {
  const body = document.querySelector(".basket__body");
  const empty = document.querySelector(".empty");
  const list = document.querySelector(".lines__list");
  let lines;
  try {
    lines = await loadBasket();
  } catch (error) {
    showBasketError(error);
    return;
  }

  function save() {
    saveCart(lines);
    showTotals(lines);
    body.hidden = lines.length === 0;
    empty.hidden = lines.length > 0;
  }

  for (const line of lines) {
    const card = createLine(line);
    const minus = card.querySelector(".stepper__minus");
    const plus = card.querySelector(".stepper__plus");
    const select = card.querySelector(".line__size");

    function refresh() {
      minus.disabled = line.qty <= 1;
      plus.disabled = line.qty >= MAX_QTY;
      updateLine(card, line);
      save();
    }

    for (const size of line.product.sizes) select.add(new Option(size, size));
    select.value = line.size;
    select.setAttribute("aria-label", "Размер — " + line.product.name);
    select.addEventListener("change", () => {
      const twin = lines.find((other) => other !== line && other.id === line.id && other.size === select.value);
      line.size = select.value;
      save();
      if (twin) location.reload();
    });
    minus.addEventListener("click", () => {
      line.qty -= 1;
      refresh();
    });
    plus.addEventListener("click", () => {
      line.qty += 1;
      refresh();
    });
    card.querySelector(".line__remove").addEventListener("click", () => {
      lines = lines.filter((other) => other !== line);
      card.remove();
      save();
    });
    card.querySelector(".line__remove").setAttribute("aria-label", "Удалить — " + line.product.name);

    list.append(card);
    makeDropdown(select);
    minus.disabled = line.qty <= 1;
    plus.disabled = line.qty >= MAX_QTY;
  }
  save();
  updatePrices();
})();
