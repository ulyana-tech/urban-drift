"use strict";

const feedback = document.querySelector(".feedback");
const fields = Array.from(feedback.querySelectorAll("[required]"));
const statusMessage = feedback.querySelector(".feedback__status");

const missing = {
  name: "Введите имя.",
  email: "Введите адрес электронной почты.",
  subject: "Укажите тему обращения.",
  message: "Напишите сообщение.",
  consent: "Подтвердите согласие на обработку данных.",
};

function getError(field) {
  if (field.type === "checkbox") return field.checked ? "" : missing.consent;

  const value = field.value.trim();
  if (!value) return missing[field.name];
  if (field.name === "name" && !/\p{L}/u.test(value)) {
    return "Имя должно содержать буквы.";
  }
  if (field.type === "email" && (field.validity.typeMismatch || !/@[^@]+\.[^.]+$/.test(value))) {
    return "Проверьте адрес. Пример — name@mail.ru.";
  }
  return "";
}

function validateField(field) {
  const error = getError(field);
  document.getElementById(field.getAttribute("aria-describedby")).textContent = error;
  field.setAttribute("aria-invalid", String(Boolean(error)));
  return !error;
}

feedback.addEventListener("input", (event) => {
  statusMessage.textContent = "";
  const field = event.target;
  if (field.hasAttribute("aria-invalid")) validateField(field);
});

feedback.addEventListener("submit", (event) => {
  event.preventDefault();
  statusMessage.textContent = "";
  const invalid = fields.filter((field) => !validateField(field));
  if (invalid.length) {
    invalid[0].focus();
    return;
  }
  statusMessage.textContent = "Проверка пройдена. В учебной версии сообщение не отправляется.";
});

feedback.querySelector(".feedback__send").disabled = false;
