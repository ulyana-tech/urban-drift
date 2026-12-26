"use strict";

(async () => {
  const form = document.querySelector("#order-form");
  const fields = Array.from(form.querySelectorAll(".recipient input"));
  const phone = form.elements.phone;
  const status = document.querySelector(".review__status");
  const methodError = document.getElementById("method-error");
  const payButton = document.querySelector(".review__pay");
  let user;
  let lines;

  try {
    user = await api("/api/me");
  } catch (error) {
    if (error.status === 401) {
      location.replace("checkout-auth.html");
      return;
    }
    showBasketError(error);
    return;
  }
  try {
    lines = await loadBasket();
  } catch (error) {
    showBasketError(error);
    return;
  }
  if (lines.length > 20 || serverCart?.owner !== user.id) {
    sessionStorage.setItem(NOTICE_KEY, lines.length > 20 ?
      "В один заказ входит до 20 позиций. Уменьшите корзину." : "Аккаунт изменился. Проверьте корзину.");
    location.replace("cart.html");
    return;
  }
  if (!lines.length) {
    location.replace("cart.html");
    return;
  }

  const list = document.querySelector(".lines__list");
  for (const line of lines) {
    const card = createLine(line);
    card.querySelector(".line__size").textContent = line.size;
    list.append(card);
  }
  showTotals(lines);
  updatePrices();
  form.elements.recipient.value = user.first_name + " " + user.last_name;
  form.elements.email.value = user.email;
  document.querySelector(".basket__body").hidden = false;

  function formatPhone(value) {
    if (/[^+\d()\s-]/.test(value) || /.+\+/.test(value)) return value;
    let digits = value.replace(/\D/g, "");
    if (!digits || digits.length > 11) return value;
    if (value.startsWith("+") && !value.startsWith("+7")) return value;
    if (/^[78]/.test(digits)) digits = digits.slice(1);
    if (digits.length > 10) return value;

    let text = "+7";
    if (digits.length) text += " (" + digits.slice(0, 3);
    if (digits.length > 3) text += ") " + digits.slice(3, 6);
    if (digits.length > 6) text += "-" + digits.slice(6, 8);
    if (digits.length > 8) text += "-" + digits.slice(8);
    return text;
  }

  function getError(field) {
    const value = field.value.trim();
    if (!value) return "Заполните поле.";
    switch (field.name) {
      case "recipient":
        if (!/^\p{L}+(?:[-'’]\p{L}+)*(?:\s+\p{L}+(?:[-'’]\p{L}+)*)+$/u.test(value)) {
          return "Укажите имя и фамилию, например Анна Смирнова.";
        }
        break;
      case "phone":
        if (!/^\+7 \(\d{3}\) \d{3}-\d{2}-\d{2}$/.test(value)) {
          return "Введите телефон в формате +7 (999) 123-45-67.";
        }
        break;
      case "email":
        if (field.validity.typeMismatch || !/@[^@]+\.[^.]+$/.test(value)) {
          return "Проверьте адрес. Пример — name@mail.ru.";
        }
        break;
      case "address":
        if (value.length < 8 || !/\p{L}/u.test(value) || !/\d/.test(value)) {
          return "Укажите город, улицу и номер дома.";
        }
        break;
    }
    return "";
  }

  function validate(field) {
    const error = getError(field);
    document.getElementById(field.getAttribute("aria-describedby")).textContent = error;
    field.setAttribute("aria-invalid", String(Boolean(error)));
    return !error;
  }

  phone.addEventListener("input", () => {
    if (phone.selectionStart === phone.value.length) phone.value = formatPhone(phone.value);
  });
  for (const field of fields) {
    field.addEventListener("blur", () => {
      if (field === phone) phone.value = formatPhone(phone.value.trim());
      validate(field);
    });
    field.addEventListener("input", () => {
      if (field.hasAttribute("aria-invalid")) validate(field);
    });
  }
  form.addEventListener("input", () => {
    status.textContent = "";
    methodError.textContent = "";
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = "";
    phone.value = formatPhone(phone.value.trim());
    const invalid = fields.filter((field) => !validate(field));
    const payment = form.querySelector('[name="method"]:checked');
    methodError.textContent = payment ? "" : "Выберите способ оплаты.";
    if (invalid.length || !payment) {
      const first = invalid[0] || form.querySelector('[name="method"]');
      first.focus();
      first.scrollIntoView({ block: "center" });
      return;
    }

    payButton.disabled = true;
    status.textContent = "Отправляем заказ…";
    try {
      const order = await api("/api/orders", {
        method: "POST",
        body: {
          cart_owner: user.id,
          recipient: form.elements.recipient.value.trim(),
          phone: phone.value,
          address: form.elements.address.value.trim(),
          payment: payment.value,
          items: lines.map((line) => ({ product_id: line.id, size: line.size, quantity: line.qty })),
        },
      });
      location.replace("success.html?order=" + order.id);
    } catch (error) {
      if (error.status === 401) {
        location.replace("checkout-auth.html");
        return;
      }
      status.textContent = error.message;
      payButton.disabled = false;
    }
  });
})();
