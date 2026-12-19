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
      form.addEventListener("input", (event) => {
        setError(event.target, "");
        if (!isRegister) fields.forEach((input) => setError(input, ""));
      });
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const { email, password, repeat, first, last } = form.elements;
        for (const input of fields) {
          const label = input.labels[0].textContent;
          setError(
            input,
            !input.value.trim()
              ? "Заполни поле «" + label + "»"
              : input.validity.typeMismatch
                ? "Проверь адрес электронной почты"
                : ""
          );
        }
        if (isRegister && password.value && password.value.length < 8) {
          setError(password, "Пароль должен быть не короче 8 символов");
        }
        if (isRegister && repeat.value && repeat.value !== password.value) {
          setError(repeat, "Пароли не совпадают");
        }
        const invalid = form.querySelector('[aria-invalid="true"]');
        if (invalid) {
          invalid.focus();
          return;
        }

        const submit = form.querySelector(".account__button");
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
          if (error.status === 409) setError(email, error.message);
          else setError(password, error.message);
          password.focus();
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
