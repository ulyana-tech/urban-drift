"use strict";

let currencyFormat = null;

function formatPrice(rubles) {
  if (currencyFormat) return currencyFormat(rubles);
  return rubles.toLocaleString("ru-RU") + " ₽";
}

function updatePrices() {
  for (const node of document.querySelectorAll("[data-rub]")) {
    node.textContent = (node.dataset.prefix || "") + formatPrice(Number(node.dataset.rub));
  }
}

(() => {
  const endpoint = "https://www.cbr-xml-daily.ru/daily_json.js";
  const selector = document.createElement("select");
  selector.className = "currency";
  selector.setAttribute("aria-label", "Валюта цен");
  for (const [code, symbol] of Object.entries({ RUB: "₽", USD: "$", EUR: "€" })) {
    const option = new Option(symbol, code);
    option.dataset.hint = code;
    selector.add(option);
  }
  document.querySelector(".header__actions").prepend(selector);
  const notice = document.createElement("div");
  notice.className = "currency-status";
  notice.setAttribute("role", "status");
  document.querySelector(".header").after(notice);

  let data;
  let controller;

  function saveChoice(code) {
    try {
      sessionStorage.setItem("urban-drift-currency", code);
    } catch {}
  }

  async function changeCurrency() {
    controller?.abort();
    const code = selector.value;
    currencyFormat = null;
    updatePrices();
    notice.textContent = "";
    if (code === "RUB") {
      saveChoice(code);
      return;
    }

    const request = new AbortController();
    controller = request;
    const timeout = setTimeout(() => request.abort(), 10000);
    try {
      if (!data) {
        notice.textContent = "Загружаем курсы валют…";
        const response = await fetch(endpoint, { signal: request.signal });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const json = await response.json();
        if (request !== controller || selector.value !== code) return;
        data = json;
      }
      const currency = data.Valute[code];
      const rate = currency.Value / currency.Nominal;
      const date = new Date(data.Date);
      if (!Number.isFinite(rate) || rate <= 0 || !Number.isFinite(date.getTime())) {
        throw new Error("Некорректные данные курса");
      }
      const money = new Intl.NumberFormat("ru-RU", { style: "currency", currency: code });
      currencyFormat = (rubles) => money.format(rubles / rate);
      updatePrices();
      const source = document.createElement("a");
      source.href = "https://www.cbr-xml-daily.ru/";
      source.textContent = "Курс ЦБ РФ";
      const day = date.toLocaleDateString("ru-RU", { timeZone: "Europe/Moscow" });
      notice.replaceChildren(source, " на " + day + " · 1 " + code + " ≈ " + rate.toFixed(4).replace(".", ",") + " ₽");
      saveChoice(code);
    } catch {
      if (request !== controller || selector.value !== code) return;
      data = null;
      currencyFormat = null;
      selector.value = "RUB";
      refreshDropdown(selector);
      saveChoice("RUB");
      updatePrices();
      notice.textContent = "Курс недоступен. Цены в рублях. Выберите валюту ещё раз, чтобы повторить.";
    } finally {
      clearTimeout(timeout);
    }
  }

  selector.addEventListener("change", changeCurrency);
  window.addEventListener("pageshow", () => {
    try {
      selector.value = sessionStorage.getItem("urban-drift-currency") || "RUB";
    } catch {
      selector.value = "RUB";
    }
    refreshDropdown(selector);
    changeCurrency();
  });
})();
