"use strict";

(async () => {
  const grid = document.querySelector(".hits__grid");
  let products;
  try {
    products = await api("/api/products");
  } catch (error) {
    showLoadError(grid, error);
    return;
  }

  renderCards(grid, products.filter((product) => product.is_hit));
  document.getElementById("models-count").textContent = products.length;

  for (const node of document.querySelectorAll("[data-from]")) {
    const categories = node.dataset.from.split(" ");
    const prices = products
      .filter((product) => categories.includes(product.category) && product.price !== null)
      .map((product) => product.price);
    if (!prices.length) continue;
    node.dataset.rub = Math.min(...prices);
    node.dataset.prefix = "от ";
  }
  updatePrices();
})();
