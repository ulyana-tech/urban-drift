"use strict";

// Учебный прототип. Данные существуют только в текущей вкладке.
(() => {
  const store = sessionStorage;
  const get = id => document.getElementById(id);
  const demo = "sasha@example.com";
  const users = JSON.parse(store.udUsers || "{}");
  const today = () => new Date().toLocaleDateString("ru-RU");
  users[demo] ??= {
    name: "Александра Орлова", date: "12.11.2026",
    orders: [{
      number: 1048, date: "19.12.2026", recipient: "Александра Орлова",
      address: "Москва, ул. Лесная, д. 8, кв. 12",
      items: [
        ["owners.jpg","Худи Owners Club","Графит","M",1,7400],
        ["taji.jpg","Широкие джинсы Taji","Белый","S",1,6900],
        ["full.jpg","Худи Starblazer","Розовый","M",1,6400]
      ]
    }]
  };
  store.udUsers = JSON.stringify(users);
  const user = users[store.udEmail];
  if (user?.orders.length || get("number")) {
    document.querySelector(".header__cart span").textContent = "0";
    document.querySelector(".header__cart").href = "cart-empty.html";
  }
  if (get("number")) {
    if (!user?.orders.length) return location.replace("account.html");
    get("number").textContent = user.orders[0].number;
    return;
  }
  if (!get("profile")) return;
  function show() {
    const tabs = user ? ["profile","orders"] : ["login","register"];
    const hash = location.hash.slice(1);
    const current = tabs.includes(hash) ? hash : tabs[0];
    for (const link of document.querySelectorAll(".account__nav a")) {
      const key = link.hash.slice(1);
      link.hidden = !tabs.includes(key);
      if (key === current) link.setAttribute("aria-current","page");
      else link.removeAttribute("aria-current");
      get(key).hidden = key !== current;
    }
    scrollTo({top:0,behavior:"instant"});
  }
  window.addEventListener("hashchange", show);
  window.addEventListener("pageshow", e => {
    if (e.persisted && users[store.udEmail] !== user) location.reload();
    else show();
  });
  show();
  if (user) {
    document.querySelector(".heading__label").textContent = "MY SPACE";
    get("full-name").textContent = user.name;
    get("date").textContent = user.date;
    get("email").textContent = store.udEmail;
    get("logout").onclick = () => {
      store.removeItem("udEmail");
      location.replace("account.html?guest");
    };
    get("empty").hidden = !!user.orders.length;
    user.orders.forEach(renderOrder);
    return;
  }

  for (const eye of document.querySelectorAll(".auth__eye")) {
    eye.onclick = () => {
      const input = get(eye.getAttribute("aria-controls"));
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      eye.setAttribute("aria-pressed", String(visible));
      eye.setAttribute("aria-label", visible ? "Скрыть пароль" : "Показать пароль");
    };
  }
  function error(input, message) {
    input.setAttribute("aria-invalid",String(!!message));
    get(input.id+"-error").textContent = message;
  }
  async function verifier(password,salt) {
    const encode = s => new TextEncoder().encode(s);
    const key = await crypto.subtle.importKey("raw",encode(password),"PBKDF2",false,["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({
      name:"PBKDF2",hash:"SHA-256",iterations:600000,salt:encode(salt)
    },key,256);
    return Array.from(new Uint8Array(bits)).join(".");
  }
  for (const form of document.forms) {
    if (!form.matches(".account__panel")) continue;
    const reg = form.id === "register";
    const fields = Array.from(form.querySelectorAll("input"));
    form.oninput = e => {
      error(e.target,"");
      if (!reg) fields.forEach(input => error(input,""));
    };
    form.onsubmit = async e => {
      e.preventDefault();
      const {email,password,repeat,first,last} = form.elements;
      const key = email.value.trim().toLowerCase();
      for (const input of fields) {
        const label = input.labels[0].textContent;
        error(input,!input.value.trim() ? "Заполни поле «"+label+"»" :
          input.validity.typeMismatch ? "Проверь адрес электронной почты" : "");
      }
      if (reg && users[key]) error(email,"Эта почта уже зарегистрирована");
      if (reg && repeat.value && repeat.value !== password.value) error(repeat,"Пароли не совпадают");
      const invalid = form.querySelector('[aria-invalid="true"]');
      if (invalid) return invalid.focus();
      const submit = form.querySelector(".account__button");
      submit.disabled = true;
      try {
        if (reg) {
          const salt = crypto.randomUUID();
          const hash = await verifier(password.value,salt);
          users[key] = {name:first.value.trim()+" "+last.value.trim(),date:today(),orders:[],salt,hash};
          store.udUsers = JSON.stringify(users);
        } else {
          const record = users[key];
          const valid = key === demo ? password.value === "Urban2026" :
            record && record.hash === await verifier(password.value,record.salt);
          if (!valid) {
            email.setAttribute("aria-invalid","true");
            error(password,"Неверная почта или пароль");
            return password.focus();
          }
        }
        store.udEmail = key;
        const next = location.search === "?checkout" && store.udNext;
        store.removeItem("udNext");
        location.replace(next && /^checkout\.html(#checkout[-\w]*)?$/.test(next)
          ? next : "account.html?member#" + (reg ? "orders" : "profile"));
      } catch {
        error(password,"Открой сайт через localhost и повтори попытку.");
      } finally { submit.disabled = false; }
    };
  }

  function renderOrder(order) {
    const card = get("order").content.firstElementChild.cloneNode(true);
    const find = selector => card.querySelector(selector);
    const money = n => n.toLocaleString("ru-RU")+" ₽";
    const count = order.items.reduce((n,item) => n+item[4],0);
    const word = new Intl.PluralRules("ru").select(count);
    find("h2 span").textContent = "№ "+order.number;
    find(".order__date").textContent = order.date+"　·　"+count+" "+({one:"товар",few:"товара"}[word] || "товаров");
    let total = 0;
    for (const [image,name,color,size,qty,price] of order.items) {
      const item = document.createElement("div");
      item.className = "order__item";
      item.innerHTML = "<img><div><b></b><small></small><p><span></span><strong></strong></p></div>";
      item.querySelector("img").src = "assets/images/products/"+encodeURIComponent(image);
      item.querySelector("img").alt = name;
      item.querySelector("b").textContent = name;
      item.querySelector("small").textContent = color+"　·　Размер "+size;
      item.querySelector("span").textContent = qty+" шт.";
      item.querySelector("strong").textContent = money(qty*price);
      total += qty*price;
      find(".order__items").append(item);
    }
    find(".order__total strong").textContent = money(total);
    const details = find("dl");
    for (const [key,value] of [["Получатель",order.recipient],["Доставка","Курьером с примеркой · бесплатно"],["Адрес",order.address]]) {
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = key;
      dd.textContent = value;
      details.append(dt,dd);
    }
    const button = find("button");
    button.onclick = () => {
      const open = card.classList.toggle("order--open");
      details.hidden = !open;
      button.setAttribute("aria-expanded",String(open));
      button.textContent = open ? "СВЕРНУТЬ　↑" : "ПОДРОБНЕЕ　↓";
    };
    get("orders").append(card);
  }
})();
