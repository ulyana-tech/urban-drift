"use strict";

const listing = document.querySelector(".listing");
const grid = listing.querySelector(".listing__grid");
const categories = listing.querySelectorAll(".filters__link");
const sorting = listing.querySelector(".sorting__select");
const search = listing.querySelector(".listing__query");
const results = listing.querySelector(".listing__results");
const more = listing.querySelector(".listing__check");
const pageSize = 12;

// Сохраняем исходный порядок для режима «Популярные».
const products = Array.from(grid.children, (card) => ({
  card,
  name: card.querySelector(".product__name").textContent.trim().toLowerCase(),
  price: Number(getComputedStyle(card).getPropertyValue("--unit")) || null,
}));

function comparePrices(a, b) {
  // Товары с ценой по запросу всегда идут после товаров с ценой.
  if (a.price === null) return b.price === null ? 0 : 1;
  if (b.price === null) return -1;
  return sorting.value === "asc" ? a.price - b.price : b.price - a.price;
}

function renderCatalog() {
  const category = Array.from(categories).find((link) => link.hash === location.hash) || categories[0];
  for (const link of categories) {
    if (link === category) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }

  const query = search.value.trim().toLowerCase();
  const matches = products.filter(({ card, name }) => {
    const inCategory = category.id === "all" || card.classList.contains("product--" + category.id);
    return inCategory && name.includes(query);
  });
  if (sorting.value !== "popular") matches.sort(comparePrices);

  const visible = more.checked ? matches : matches.slice(0, pageSize);
  grid.replaceChildren(...visible.map((product) => product.card));
  grid.hidden = matches.length === 0;
  listing.querySelector(".listing__more").hidden = matches.length <= pageSize;
  results.textContent = matches.length
    ? "Показано " + visible.length + " из " + matches.length
    : "Ничего не найдено";
}

function updateFilters() {
  more.checked = false;
  renderCatalog();
}

function resetCatalog() {
  search.value = "";
  sorting.value = "popular";
  history.replaceState(null, "", location.pathname + location.search);
  updateFilters();
  search.focus();
}

listing.classList.add("listing--interactive");
listing.querySelector(".listing__search").hidden = false;
listing.querySelector(".listing__count").hidden = true;
listing.querySelector(".listing__reset").addEventListener("click", resetCatalog);
search.addEventListener("input", updateFilters);
window.addEventListener("hashchange", updateFilters);
window.addEventListener("pageshow", renderCatalog);
sorting.addEventListener("change", renderCatalog);
more.addEventListener("change", renderCatalog);
renderCatalog();

const searchButton = document.querySelector(".header__search");
searchButton.disabled = false;
function openSearch() {
  search.focus({ preventScroll: true });
  search.scrollIntoView({ block: "center" });
  search.select();
}

searchButton.addEventListener("click", openSearch);
if (location.hash === "#search") openSearch();
