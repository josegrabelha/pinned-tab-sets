// Vertical drag and drop for the tab set rows, using pointer events instead of
// the native HTML5 drag API.  A placeholder shows the drop target while dragging
// and the other rows animate to their new position.
// onReorder receives the ids of the rows in their new order.
export function enableSorting(area, onReorder) {
  var rows = area.querySelectorAll('.load-row');
  // Internal state shared across handlers
  var draggingEl = null;
  var placeholder = null;
  var startY = 0;
  var startTop = 0;
  var currentIndex = 0;
  // Map to store the initial vertical positions of rows when a drag starts.
  var initialPositions = new Map();

  // Record the current top position of each row. Called at pointerdown
  // and after each placeholder move to keep animation deltas accurate.
  function recordInitialPositions() {
    initialPositions.clear();
    area.querySelectorAll('.load-row').forEach(function (row) {
      var rect = row.getBoundingClientRect();
      initialPositions.set(row, rect.top);
    });
  }

  // Animate rows into their new positions by applying a temporary
  // translateY transform based on the difference between old and new
  // top coordinates. This uses the FLIP technique to smoothly
  // transition items when their DOM order changes.
  function animateReorder() {
    // Capture new positions and compute delta for each row
    var rowsArr = Array.from(area.querySelectorAll('.load-row'));
    rowsArr.forEach(function (row) {
      if (row === draggingEl) return;
      var oldTop = initialPositions.get(row);
      var newRect = row.getBoundingClientRect();
      var newTop = newRect.top;
      var delta = oldTop - newTop;
      if (delta) {
        // Apply inverse transform to start at old position
        row.style.transition = 'none';
        row.style.transform = 'translateY(' + delta + 'px)';
        // Force reflow before clearing the transform
        row.getBoundingClientRect();
        // Animate to natural position
        row.style.transition = 'transform 150ms ease';
        row.style.transform = '';
      }
    });
    // Update stored positions for next move
    rowsArr.forEach(function (row) {
      var rtop = row.getBoundingClientRect().top;
      initialPositions.set(row, rtop);
    });
  }

  // Clean up any previous pointer handlers to prevent duplicates
  rows.forEach(function (row) {
    // Remove any native drag attribute to avoid conflicting behaviours
    row.removeAttribute('draggable');
    // Remove previous handlers if they exist to prevent duplicates
    if (row._onPointerDown) {
      row.removeEventListener('pointerdown', row._onPointerDown);
    }
    // Disable default touch gestures to prevent scrolling during drag
    row.style.touchAction = 'none';
    // Attach new pointerdown handler bound to this row
    row._onPointerDown = onPointerDown.bind(row);
    row.addEventListener('pointerdown', row._onPointerDown);
  });

  function onPointerDown(e) {
    // Only initiate drag when the handle is the event target or
    // contained within the handle element. This prevents dragging
    // when clicking on buttons or other controls.
    var isHandle = e.target && (e.target.classList.contains('drag-handle') || e.target.closest('.drag-handle'));
    if (!isHandle) {
      return;
    }
    // Reordering a filtered list would scramble the hidden sets
    if (area.classList.contains('searching')) return;
    // Only react to primary button (usually left mouse button)
    if (e.button !== 0) {
      return;
    }
    e.preventDefault();
    draggingEl = this;
    // Capture the starting pointer Y coordinate and the top of the element
    var rect = draggingEl.getBoundingClientRect();
    startY = e.clientY;
    startTop = rect.top;
    // Determine current index of the element within its siblings
    var siblings = Array.from(area.querySelectorAll('.load-row'));
    currentIndex = siblings.indexOf(draggingEl);
    // Create and insert a placeholder right after the dragging element
    placeholder = document.createElement('div');
    placeholder.className = 'placeholder-row';
    placeholder.style.height = rect.height + 'px';
    placeholder.style.width = rect.width + 'px';
    draggingEl.parentNode.insertBefore(placeholder, draggingEl.nextSibling);
    // Set styles on the dragging element to float above the list
    draggingEl.classList.add('dragging');
    // Fix width to prevent shrinkage when positioned absolutely
    draggingEl.style.width = rect.width + 'px';
    draggingEl.style.position = 'absolute';
    draggingEl.style.pointerEvents = 'none';
    draggingEl.style.zIndex = '1000';
    // Align the element exactly where it started
    draggingEl.style.left = rect.left + 'px';
    draggingEl.style.top = rect.top + 'px';
    // Record the starting positions of all rows for FLIP animations
    recordInitialPositions();
    // Listen globally for pointermove/up to track drag motion
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
  }

  function onPointerMove(e) {
    if (!draggingEl) return;
    // Compute vertical delta only; ignore horizontal movement
    var dy = e.clientY - startY;
    // Apply translateY transform; horizontal translation locked at 0
    draggingEl.style.transform = 'translateY(' + dy + 'px)';
    // Determine the vertical midpoint of the dragged element
    var draggingRect = draggingEl.getBoundingClientRect();
    var draggingMid = draggingRect.top + draggingRect.height / 2;
    // Build a list of all sibling rows excluding the dragging element
    var siblings = Array.from(area.querySelectorAll('.load-row'));
    var otherRows = siblings.filter(function (row) { return row !== draggingEl; });
    // Find the index where the dragged element should be inserted
    var newIndex = otherRows.findIndex(function (row) {
      var rrect = row.getBoundingClientRect();
      return draggingMid < (rrect.top + rrect.height / 2);
    });
    if (newIndex === -1) {
      newIndex = otherRows.length;
    }
    if (newIndex !== currentIndex) {
      // Move the placeholder to the new position
      if (newIndex > currentIndex) {
        // Insert after the target row
        var reference = otherRows[newIndex];
        if (reference && reference.nextSibling) {
          area.insertBefore(placeholder, reference.nextSibling);
        } else {
          area.appendChild(placeholder);
        }
      } else {
        // Insert before the target row
        var beforeRef = otherRows[newIndex];
        area.insertBefore(placeholder, beforeRef);
      }
      currentIndex = newIndex;
      // Run the FLIP animation after repositioning placeholder
      animateReorder();
    }
  }

  function onPointerUp() {
    if (!draggingEl) return;
    // Remove global listeners
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    // Reset styles on dragged element
    draggingEl.classList.remove('dragging');
    draggingEl.style.removeProperty('transform');
    draggingEl.style.removeProperty('position');
    draggingEl.style.removeProperty('top');
    draggingEl.style.removeProperty('left');
    draggingEl.style.removeProperty('z-index');
    draggingEl.style.removeProperty('width');
    draggingEl.style.removeProperty('pointer-events');
    // Insert the dragged element at the placeholder's position
    placeholder.parentNode.insertBefore(draggingEl, placeholder);
    // Remove the placeholder
    placeholder.remove();
    placeholder = null;
    // Report the new order
    var newOrder = [];
    area.querySelectorAll('.load-row').forEach(function (r) {
      var idv = r.getAttribute('data-id');
      if (idv) newOrder.push(idv);
    });
    onReorder(newOrder);
    // Clear dragging state
    draggingEl = null;
  }
}
