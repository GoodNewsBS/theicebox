(() => {
  const cards = document.querySelectorAll(
    '.card[data-order-options], .card[data-order-price], .card[data-order-tbd]'
  );

  function formatPrice(cents) {
    return `$${(cents / 100).toFixed(2)}`;
  }

  function slugify(value) {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  function parseOptions(value) {
    return value.split('|').map((entry) => {
      const separator = entry.lastIndexOf(':');
      const label = entry.slice(0, separator).trim();
      const price = Number(entry.slice(separator + 1));

      if (separator < 1 || !label || !Number.isSafeInteger(price) || price < 0) {
        throw new Error(`Invalid menu price option: ${entry}`);
      }

      return { label, price };
    });
  }

  function showMessage(element, message, isError = false) {
    element.textContent = message;
    element.classList.toggle('menu-order-error', isError);
    element.setAttribute('role', isError ? 'alert' : 'status');
  }

  function updateCartBadges() {
    let count;
    try {
      const cart = JSON.parse(localStorage.getItem('icebox_cart') || '[]');
      if (!Array.isArray(cart)) {
        throw new TypeError('The saved cart is not a valid item list.');
      }
      count = cart.reduce((total, item) => {
        const quantity = Number(item.qty);
        if (!Number.isInteger(quantity) || quantity < 0) {
          throw new TypeError('The saved cart has an invalid item quantity.');
        }
        return total + quantity;
      }, 0);
    } catch (error) {
      console.error('Unable to read cart quantities for the navbar.', error);
      count = null;
    }

    document.querySelectorAll('[data-cart-count]').forEach((badge) => {
      badge.textContent = count === null ? '(?)' : `(${count})`;
    });
  }

  function addToCart(card, title, quantityInput, status, optionSelect, fixedPrice) {
    const quantity = quantityInput.valueAsNumber;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      quantityInput.setCustomValidity('Choose a quantity from 1 to 99.');
      quantityInput.reportValidity();
      return;
    }

    quantityInput.setCustomValidity('');
    const option = optionSelect
      ? optionSelect.selectedOptions[0]
      : null;
    const price = option ? Number(option.dataset.price) : fixedPrice;
    const itemName = option && card.dataset.orderOptionName === 'option'
      ? option.value
      : option
        ? `${title} — ${option.value}`
        : title;
    const itemId = `menu-${slugify(title)}${option ? `-${slugify(option.value)}` : ''}`;

    try {
      const cart = JSON.parse(localStorage.getItem('icebox_cart') || '[]');
      if (!Array.isArray(cart)) {
        throw new TypeError('The saved cart is not a valid item list.');
      }

      const existing = cart.find((item) => item.id === itemId);
      if (existing) {
        existing.qty = Number(existing.qty) + quantity;
        if (!Number.isFinite(existing.qty)) {
          throw new TypeError('The saved cart item has an invalid quantity.');
        }
      } else {
        cart.push({ id: itemId, name: itemName, price, qty: quantity });
      }

      localStorage.setItem('icebox_cart', JSON.stringify(cart));
      quantityInput.value = '1';
      updateCartBadges();
      showMessage(status, `${quantity} × ${itemName} added to cart.`);
    } catch (error) {
      console.error('Unable to add this menu item to the cart.', error);
      showMessage(status, 'Could not update your cart. Please try again.', true);
    }
  }

  cards.forEach((card) => {
    const title = card.querySelector('h5')?.textContent.trim();
    const controls = document.createElement('div');
    controls.className = 'menu-order-controls';

    if (!title) {
      console.error('Menu order card is missing a title.', card);
      showMessage(controls, 'Ordering is unavailable for this item.', true);
      card.append(controls);
      return;
    }

    if (card.hasAttribute('data-order-tbd')) {
      const price = document.createElement('p');
      price.className = 'menu-order-price';
      price.textContent = 'Price TBD';
      controls.append(price);

      const note = document.createElement('p');
      note.className = 'menu-order-note';
      note.textContent = 'Please ask us for the current price.';
      controls.append(note);

      const button = document.createElement('button');
      button.className = 'button-glow menu-order-button';
      button.type = 'button';
      button.textContent = 'Add to Cart';
      button.disabled = true;
      button.setAttribute('aria-label', `Add ${title} to cart (unavailable until priced)`);
      controls.append(button);
      card.append(controls);
      return;
    }

    let options = [];
    if (card.dataset.orderOptions) {
      try {
        options = parseOptions(card.dataset.orderOptions);
      } catch (error) {
        console.error('Menu card has invalid price options.', error, card);
        showMessage(controls, 'Ordering is unavailable for this item.', true);
        card.append(controls);
        return;
      }
    }

    const fixedPrice = Number(card.dataset.orderPrice);
    if (!options.length && (!Number.isSafeInteger(fixedPrice) || fixedPrice < 0)) {
      console.error('Menu card is missing a valid price.', card);
      showMessage(controls, 'Ordering is unavailable for this item.', true);
      card.append(controls);
      return;
    }

    const priceDisplay = document.createElement('p');
    priceDisplay.className = 'menu-order-price';
    priceDisplay.setAttribute('aria-live', 'polite');
    controls.append(priceDisplay);

    let optionSelect = null;
    if (options.length) {
      const optionLabel = document.createElement('label');
      optionLabel.className = 'menu-order-field';
      const labelText = document.createElement('span');
      labelText.textContent = card.dataset.orderOptionName === 'option'
        ? 'Choose an item'
        : 'Choose a size';

      optionSelect = document.createElement('select');
      optionSelect.className = 'menu-order-select';
      optionSelect.setAttribute('aria-label', `${labelText.textContent} for ${title}`);

      options.forEach(({ label, price }) => {
        const option = document.createElement('option');
        option.value = label;
        option.dataset.price = String(price);
        option.textContent = `${label} — ${formatPrice(price)}`;
        optionSelect.append(option);
      });

      optionLabel.append(labelText, optionSelect);
      controls.append(optionLabel);
      priceDisplay.textContent = formatPrice(options[0].price);
      optionSelect.addEventListener('change', () => {
        priceDisplay.textContent = formatPrice(
          Number(optionSelect.selectedOptions[0].dataset.price)
        );
      });
    } else {
      priceDisplay.textContent = formatPrice(fixedPrice);
    }

    const actionRow = document.createElement('div');
    actionRow.className = 'menu-order-action';

    const quantityLabel = document.createElement('label');
    quantityLabel.className = 'menu-order-field';
    const quantityLabelText = document.createElement('span');
    quantityLabelText.textContent = 'Qty';

    const quantityInput = document.createElement('input');
    quantityInput.className = 'menu-order-quantity';
    quantityInput.type = 'number';
    quantityInput.min = '1';
    quantityInput.max = '99';
    quantityInput.step = '1';
    quantityInput.value = '1';
    quantityInput.inputMode = 'numeric';
    quantityInput.setAttribute('aria-label', `Quantity for ${title}`);
    quantityInput.addEventListener('input', () => quantityInput.setCustomValidity(''));

    quantityLabel.append(quantityLabelText, quantityInput);
    actionRow.append(quantityLabel);

    const button = document.createElement('button');
    button.className = 'button-glow menu-order-button';
    button.type = 'button';
    button.textContent = 'Add to Cart';
    button.addEventListener('click', () => {
      addToCart(card, title, quantityInput, status, optionSelect, fixedPrice);
    });
    actionRow.append(button);
    controls.append(actionRow);

    const status = document.createElement('p');
    status.className = 'menu-order-status';
    status.setAttribute('aria-live', 'polite');
    controls.append(status);
    card.append(controls);
  });

  updateCartBadges();
})();
