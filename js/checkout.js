"use strict";

(() => {
  const form = document.querySelector("#order-form");
  const fields = Array.from(form.querySelectorAll(".recipient input"));
  const phone = form.querySelector('[type="tel"]');
  const status = document.querySelector(".review__status");
  const methodError = document.getElementById("method-error");

  // Принимаем 10 цифр без кода страны или 11 цифр с 7 либо 8.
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
    switch (field.autocomplete) {
      case "name":
        if (!/^\p{L}+(?:[-'’]\p{L}+)*(?:\s+\p{L}+(?:[-'’]\p{L}+)*)+$/u.test(value)) {
          return "Укажите имя и фамилию, например Анна Смирнова.";
        }
        break;
      case "tel":
        if (!/^\+7 \(\d{3}\) \d{3}-\d{2}-\d{2}$/.test(formatPhone(value))) {
          return "Введите телефон в формате +7 (999) 123-45-67.";
        }
        break;
      case "email":
        if (field.validity.typeMismatch || !/@[^@]+\.[^.]+$/.test(value)) {
          return "Проверьте адрес. Пример — name@mail.ru.";
        }
        break;
      case "street-address":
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
  window.addEventListener("hashchange", () => { status.textContent = ""; });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    status.textContent = "";
    const invalid = fields.filter((field) => !validate(field));
    const payment = form.querySelector('[name="method"]:checked');
    methodError.textContent = payment ? "" : "Выберите способ оплаты.";
    if (invalid.length || !payment) {
      const first = invalid[0] || form.querySelector('[name="method"]');
      first.focus();
      first.scrollIntoView({ block: "center" });
      return;
    }
    status.textContent = "Данные проверены. Это учебный режим — заказ не отправлен, деньги не списаны.";
    status.scrollIntoView({ block: "nearest" });
  });

  document.querySelector(".review__pay").disabled = false;
})();
