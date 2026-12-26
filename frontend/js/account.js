"use strict";

(async () => {
  const get = (id) => document.getElementById(id);
  const payments = { card: "Картой онлайн", sbp: "СБП", later: "При получении" };
  let user = null;

  try {
    user = await api("/api/me");
  } catch (error) {
    if (error.status !== 401) {
      const message = document.createElement("p");
      message.className = "load-error";
      message.textContent = error.message;
      document.querySelector(".account__layout").before(message);
    }
  }

  function show() {
    const tabs = user ? ["profile", "orders"] : ["login", "register"];
    const hash = location.hash.slice(1);
    const current = tabs.includes(hash) ? hash : tabs[0];
    for (const link of document.querySelectorAll(".account__nav a")) {
      const key = link.hash.slice(1);
      link.hidden = !tabs.includes(key);
      if (key === current) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
      get(key).hidden = key !== current;
    }
  }

  function formatDate(value) {
    return new Date(value.replace(" ", "T") + "Z").toLocaleDateString("ru-RU");
  }

  function renderOrder(order) {
    const card = get("order").content.firstElementChild.cloneNode(true);
    const find = (selector) => card.querySelector(selector);
    const count = order.items.reduce((sum, item) => sum + item.quantity, 0);
    const word = new Intl.PluralRules("ru").select(count);
    find("h2 span").textContent = "№ " + order.id;
    find(".order__date").textContent =
      formatDate(order.created_at) + "　·　" + count + " " + ({ one: "товар", few: "товара" }[word] || "товаров");
    for (const item of order.items) {
      const row = document.createElement("div");
      row.className = "order__item";
      const image = document.createElement("img");
      image.src = "assets/images/products/" + item.image;
      image.alt = item.name;
      const info = document.createElement("div");
      const name = document.createElement("b");
      name.textContent = item.name;
      const details = document.createElement("small");
      details.textContent = item.color + "　·　Размер " + item.size;
      const line = document.createElement("p");
      const qty = document.createElement("span");
      qty.textContent = item.quantity + " шт.";
      const price = document.createElement("strong");
      setPrice(price, item.price * item.quantity);
      line.append(qty, price);
      info.append(name, details, line);
      row.append(image, info);
      find(".order__items").append(row);
    }
    setPrice(find(".order__total strong"), order.total);
    const list = find("dl");
    const rows = [
      ["Получатель", order.recipient],
      ["Доставка", "Курьером с примеркой · бесплатно"],
      ["Адрес", order.address],
      ["Оплата", payments[order.payment]],
    ];
    for (const [key, value] of rows) {
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = key;
      dd.textContent = value;
      list.append(dt, dd);
    }
    const button = find("button");
    button.addEventListener("click", () => {
      const open = card.classList.toggle("order--open");
      list.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
      button.textContent = open ? "СВЕРНУТЬ　↑" : "ПОДРОБНЕЕ　↓";
    });
    find("h2 b").textContent = { new: "Новый", cancelled: "Отменён", processing: "В обработке" }[order.status];
    if (order.status === "new") {
      const cancel = document.createElement("button");
      cancel.className = "button account__button order__cancel";
      cancel.textContent = "ОТМЕНИТЬ ЗАКАЗ";
      cancel.addEventListener("click", async () => {
        if (!confirm("Отменить заказ № " + order.id + "?")) return;
        cancel.disabled = true;
        try {
          await api("/api/orders/" + order.id + "/cancel", { method: "POST" });
          find("h2 b").textContent = "Отменён";
          cancel.remove();
        } catch (error) {
          alert(error.message);
          cancel.disabled = false;
        }
      });
      card.append(cancel);
    }
    get("orders").append(card);
  }

  async function showProfile() {
    document.querySelector(".heading__label").textContent = "MY SPACE";
    get("full-name").textContent = user.first_name + " " + user.last_name;
    get("email").textContent = user.email;
    get("date").textContent = formatDate(user.created_at);
    get("logout").addEventListener("click", async () => {
      try {
        await api("/api/logout", { method: "POST" });
      } catch {}
      location.replace("account.html#login");
      location.reload();
    });
    try {
      const orders = await api("/api/orders");
      get("empty").hidden = orders.length > 0;
      orders.forEach(renderOrder);
      updatePrices();
    } catch (error) {
      get("empty").querySelector("h2").textContent = error.message;
    }
  }

  function setError(input, message) {
    input.setAttribute("aria-invalid", String(Boolean(message)));
    get(input.id + "-error").textContent = message;
  }

  function setupForms() {
    for (const eye of document.querySelectorAll(".auth__eye")) {
      eye.addEventListener("click", () => {
        const input = get(eye.getAttribute("aria-controls"));
        const visible = input.type === "password";
        input.type = visible ? "text" : "password";
        eye.setAttribute("aria-pressed", String(visible));
        eye.setAttribute("aria-label", visible ? "Скрыть пароль" : "Показать пароль");
      });
    }

    for (const form of [get("login"), get("register")]) {
      const isRegister = form.id === "register";
      const fields = Array.from(form.querySelectorAll("input"));
      const { email, password, repeat, first, last } = form.elements;
      const submit = form.querySelector(".account__button");
      const status = document.createElement("p");
      status.className = "load-error";
      status.setAttribute("role", "alert");
      status.hidden = true;
      submit.before(status);

      function validate(input) {
        const value = input.value.trim();
        let message = "";
        if (!value) {
          message = "Заполни поле «" + input.labels[0].textContent + "»";
        } else if (input === first || input === last) {
          if ([...value].length > 50) message = "Максимум 50 символов";
          else if (!/^\p{L}[\p{L}\p{M}]*(?:[ '’\-]\p{L}[\p{L}\p{M}]*)*$/u.test(value)) {
            message = "Введи буквы. Между частями можно поставить пробел, дефис или апостроф";
          }
        } else if (input === email) {
          if (input.validity.typeMismatch || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value) ||
              value.startsWith(".") || value.includes("..") || value.includes(".@")) {
            message = "Проверь почту. Пример — name@mail.ru";
          }
        } else if (input === password) {
          if (isRegister && [...input.value].length < 8) message = "Пароль должен содержать минимум 8 символов";
          else if (new TextEncoder().encode(input.value).length > 72) {
            message = "Пароль слишком длинный. Максимум 72 байта в UTF-8";
          }
        } else if (input === repeat && input.value !== password.value) {
          message = "Пароли не совпадают";
        }
        setError(input, message);
      }

      for (const input of fields) {
        input.addEventListener("blur", () => {
          if (input.getAttribute("aria-invalid") !== "true") validate(input);
        });
        input.addEventListener("input", () => {
          status.hidden = true;
          validate(input);
          if (isRegister && input === password && repeat.value) validate(repeat);
        });
      }
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (submit.disabled) return;
        status.hidden = true;
        fields.forEach(validate);
        const invalid = form.querySelector('[aria-invalid="true"]');
        if (invalid) {
          invalid.focus();
          return;
        }

        submit.disabled = true;
        try {
          if (isRegister) {
            await api("/api/register", {
              method: "POST",
              body: {
                first_name: first.value.trim(),
                last_name: last.value.trim(),
                email: email.value.trim(),
                password: password.value,
              },
            });
          } else {
            await api("/api/login", {
              method: "POST",
              body: { email: email.value.trim(), password: password.value },
            });
          }
          if (location.search === "?checkout") {
            location.replace("checkout.html");
          } else {
            location.replace("account.html#" + (isRegister ? "orders" : "profile"));
            location.reload();
          }
        } catch (error) {
          const field = error.status === 409 ? email :
            { first_name: first, last_name: last, email, password }[error.field];
          if (fields.includes(field)) {
            setError(field, error.message);
            field.focus();
          } else {
            status.hidden = false;
            status.textContent = error.message;
          }
        } finally {
          submit.disabled = false;
        }
      });
    }
  }

  window.addEventListener("hashchange", show);
  show();
  if (user) showProfile();
  else setupForms();
})();
