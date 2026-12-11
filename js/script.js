// One key stores the complete application state.
const STORAGE_KEY = "lootSplitterState";

// This identifier must match the route and the JSON payload exactly.
const STUDENT_ID = "andrewChamroeun";
const SERVER_BASE_URL = "https://goldtop.hopto.org";

// Shared application state. The loot array remains the source of truth.
let loot = [];
let partySize = 1;

const partySizeInput = document.getElementById("party-size");
const lootNameInput = document.getElementById("loot-name");
const lootValueInput = document.getElementById("loot-value");
const lootQuantityInput = document.getElementById("loot-quantity");

const partyMessage = document.getElementById("party-message");
const addMessage = document.getElementById("add-message");
const splitMessage = document.getElementById("split-message");
const serverMessage = document.getElementById("server-message");

const addLootButton = document.getElementById("add-loot-button");
const splitLootButton = document.getElementById("split-loot-button");
const resetAllButton = document.getElementById("reset-all-button");
const syncServerButton = document.getElementById("sync-server-button");
const loadServerButton = document.getElementById("load-server-button");

const noLootMessage = document.getElementById("no-loot-message");
const lootTable = document.getElementById("loot-table");
const lootRows = document.getElementById("loot-rows");
const listTotalRow = document.getElementById("list-total-row");
const listTotal = document.getElementById("list-total");
const results = document.getElementById("results");
const splitTotal = document.getElementById("split-total");
const perMember = document.getElementById("per-member");

// Display a message without using browser dialogs.
function showMessage(element, message, type) {
    element.textContent = message;
    element.className = "message";

    if (type !== "") {
        element.classList.add(type);
    }
}

// Check the currently visible party-size input.
function isPartySizeValid() {
    const rawPartySize = partySizeInput.value;
    const currentPartySize = Number(rawPartySize);

    return rawPartySize !== "" &&
        Number.isInteger(currentPartySize) &&
        currentPartySize >= 1 &&
        partySizeInput.validity.valid;
}

// Save the complete valid application state as one JSON string.
function saveState() {
    const state = {
        loot: loot,
        partySize: partySize
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// Check whether one loot entry has the Phase 3 structure and values.
function isLootItemValid(item) {
    return item !== null &&
        typeof item === "object" &&
        !Array.isArray(item) &&
        typeof item.name === "string" &&
        item.name.trim() !== "" &&
        typeof item.value === "number" &&
        Number.isFinite(item.value) &&
        item.value >= 0 &&
        typeof item.quantity === "number" &&
        Number.isInteger(item.quantity) &&
        item.quantity >= 1;
}

// Validate the complete server state before assigning any part of it.
function isServerStateValid(serverState) {
    if (serverState === null ||
        typeof serverState !== "object" ||
        Array.isArray(serverState) ||
        !Object.prototype.hasOwnProperty.call(serverState, "loot") ||
        !Object.prototype.hasOwnProperty.call(serverState, "partySize") ||
        !Array.isArray(serverState.loot) ||
        !Number.isInteger(serverState.partySize) ||
        serverState.partySize < 1) {
        return false;
    }

    for (let i = 0; i < serverState.loot.length; i++) {
        if (!isLootItemValid(serverState.loot[i])) {
            return false;
        }
    }

    return true;
}

// Retrieve, parse, and validate saved local state before the first render.
function restoreState() {
    const savedState = localStorage.getItem(STORAGE_KEY);

    if (savedState === null) {
        loot = [];
        partySize = 1;
        partySizeInput.value = partySize;
        return;
    }

    try {
        const parsed = JSON.parse(savedState);

        if (parsed === null ||
            typeof parsed !== "object" ||
            Array.isArray(parsed) ||
            !Array.isArray(parsed.loot)) {
            loot = [];
            partySize = 1;
            partySizeInput.value = partySize;
            return;
        }

        loot = [];
        for (let i = 0; i < parsed.loot.length; i++) {
            if (isLootItemValid(parsed.loot[i])) {
                loot.push({
                    name: parsed.loot[i].name.trim(),
                    value: parsed.loot[i].value,
                    quantity: parsed.loot[i].quantity
                });
            }
        }

        if (Number.isInteger(parsed.partySize) && parsed.partySize >= 1) {
            partySize = parsed.partySize;
        } else {
            partySize = 1;
        }

        partySizeInput.value = partySize;
    } catch (error) {
        loot = [];
        partySize = 1;
        partySizeInput.value = partySize;
    }
}

// Send the complete current state. This function does not mutate, save, or render.
async function syncToServer() {
    const payload = {
        studentId: STUDENT_ID,
        state: {
            loot: loot,
            partySize: partySize
        }
    };

    showMessage(serverMessage, "Sending state to the server...", "");

    try {
        const response = await fetch(SERVER_BASE_URL + "/save/" + STUDENT_ID, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            throw new Error("The server returned HTTP " + response.status + ".");
        }

        const data = await response.json();

        if (data === null ||
            typeof data !== "object" ||
            data.status !== "saved" ||
            data.studentId !== STUDENT_ID) {
            throw new Error("The server acknowledgment was not valid.");
        }

        showMessage(serverMessage, "Successfully synced state to the server.", "success");
    } catch (error) {
        showMessage(serverMessage, "Server sync failed: " + error.message, "error");
    }
}

// Load server data. No in-memory assignment occurs until all data is verified.
async function loadFromServer() {
    showMessage(serverMessage, "Requesting saved state from the server...", "");

    try {
        const response = await fetch(SERVER_BASE_URL + "/load/" + STUDENT_ID, {
            method: "GET"
        });

        if (!response.ok) {
            throw new Error("The server returned HTTP " + response.status + ".");
        }

        const data = await response.json();

        if (data === null ||
            typeof data !== "object" ||
            Array.isArray(data) ||
            data.studentId !== STUDENT_ID) {
            throw new Error("The server response or student ID was invalid.");
        }

        if (data.status === "empty") {
            showMessage(serverMessage, "The server has no saved data. Your current state was not changed.", "");
            return;
        }

        if (data.status !== "loaded" ||
            !Object.prototype.hasOwnProperty.call(data, "state") ||
            !isServerStateValid(data.state)) {
            throw new Error("The returned state did not pass validation.");
        }

        // Copy validated values only after the complete response passes validation.
        const validatedLoot = [];
        for (let i = 0; i < data.state.loot.length; i++) {
            validatedLoot.push({
                name: data.state.loot[i].name.trim(),
                value: data.state.loot[i].value,
                quantity: data.state.loot[i].quantity
            });
        }
        const validatedPartySize = data.state.partySize;

        // Required external-load lifecycle: assign, update input, save, then render.
        loot = validatedLoot;
        partySize = validatedPartySize;
        partySizeInput.value = partySize;
        saveState();
        updateUI();

        showMessage(serverMessage, "Successfully loaded and verified server state.", "success");
    } catch (error) {
        showMessage(serverMessage, "Server load failed: " + error.message + " Your current state was not changed.", "error");
    }
}

// Validate each field before changing the shared loot array.
function addLoot() {
    const name = lootNameInput.value.trim();
    const rawValue = lootValueInput.value;
    const value = Number(rawValue);
    const rawQuantity = lootQuantityInput.value;
    const quantity = Number(rawQuantity);

    if (name === "") {
        showMessage(addMessage, "Please enter a loot name.", "error");
        lootNameInput.focus();
        return;
    }

    if (rawValue === "" || !Number.isFinite(value) || value < 0 ||
        !lootValueInput.validity.valid) {
        showMessage(addMessage, "Enter a valid loot value of $0.00 or more.", "error");
        lootValueInput.focus();
        return;
    }

    if (rawQuantity === "" || !Number.isInteger(quantity) || quantity < 1 ||
        !lootQuantityInput.validity.valid) {
        showMessage(addMessage, "Enter a whole-number quantity of at least 1.", "error");
        lootQuantityInput.focus();
        return;
    }

    loot.push({
        name: name,
        value: Math.round(value * 100) / 100,
        quantity: quantity
    });

    showMessage(addMessage, name + " was added to the loot list.", "success");
    lootNameInput.value = "";
    lootValueInput.value = "";
    lootQuantityInput.value = "";
    lootNameInput.focus();

    saveState();
    updateUI();
}

// Remove one selected item, save the mutation, and render the new state.
function removeLoot(index) {
    loot.splice(index, 1);
    showMessage(addMessage, "The selected item was removed.", "success");
    saveState();
    updateUI();
}

// A valid party-size change updates persistent state.
function handlePartySizeInput() {
    if (isPartySizeValid()) {
        partySize = Number(partySizeInput.value);
        saveState();
    }

    updateUI();
}

// Reset memory and persistent storage to the default application state.
function resetAll() {
    loot = [];
    partySize = 1;
    partySizeInput.value = partySize;
    localStorage.removeItem(STORAGE_KEY);

    showMessage(addMessage, "", "");
    showMessage(partyMessage, "", "");
    showMessage(splitMessage, "The application has been reset.", "success");
    showMessage(serverMessage, "", "");
    updateUI();
}

// Calculate and render the entire interface from current in-memory state.
function updateUI() {
    let total = 0;

    for (let i = 0; i < loot.length; i++) {
        total += loot[i].value * loot[i].quantity;
    }

    const hasLoot = loot.length > 0;
    const validVisiblePartySize = isPartySizeValid();

    lootRows.innerHTML = "";

    if (hasLoot) {
        noLootMessage.classList.add("hidden");
        lootTable.classList.remove("hidden");
        listTotalRow.classList.remove("hidden");

        for (let i = 0; i < loot.length; i++) {
            const row = document.createElement("div");
            row.className = "loot-row";
            row.setAttribute("role", "row");

            const nameCell = document.createElement("div");
            nameCell.className = "loot-cell";
            nameCell.setAttribute("role", "cell");
            nameCell.textContent = loot[i].name;

            const valueCell = document.createElement("div");
            valueCell.className = "loot-cell";
            valueCell.setAttribute("role", "cell");
            valueCell.textContent = "$" + loot[i].value.toFixed(2);

            const quantityCell = document.createElement("div");
            quantityCell.className = "loot-cell";
            quantityCell.setAttribute("role", "cell");
            quantityCell.textContent = loot[i].quantity;

            const actionCell = document.createElement("div");
            actionCell.className = "loot-cell";
            actionCell.setAttribute("role", "cell");

            const removeButton = document.createElement("button");
            removeButton.type = "button";
            removeButton.textContent = "Remove";
            removeButton.setAttribute("aria-label", "Remove " + loot[i].name);
            removeButton.addEventListener("click", function () {
                removeLoot(i);
            });

            actionCell.appendChild(removeButton);
            row.appendChild(nameCell);
            row.appendChild(valueCell);
            row.appendChild(quantityCell);
            row.appendChild(actionCell);
            lootRows.appendChild(row);
        }

        listTotal.textContent = "$" + total.toFixed(2);
    } else {
        noLootMessage.classList.remove("hidden");
        lootTable.classList.add("hidden");
        listTotalRow.classList.add("hidden");
    }

    const canSplit = hasLoot && validVisiblePartySize;
    splitLootButton.disabled = !canSplit;

    if (canSplit) {
        const currentPartySize = Number(partySizeInput.value);
        const share = total / currentPartySize;

        splitTotal.textContent = "$" + total.toFixed(2);
        perMember.textContent = "$" + share.toFixed(2);
        results.classList.remove("hidden");
        showMessage(partyMessage, "", "");
        showMessage(splitMessage, "The split updates automatically when the loot or party size changes.", "success");
    } else {
        results.classList.add("hidden");

        if (hasLoot && !validVisiblePartySize) {
            showMessage(partyMessage, "Enter a whole-number party size of at least 1 to see the split.", "error");
        } else {
            showMessage(partyMessage, "", "");
        }

        if (!hasLoot) {
            showMessage(splitMessage, "Add at least one loot item to enable splitting.", "");
        } else if (validVisiblePartySize) {
            showMessage(splitMessage, "The split result is unavailable.", "");
        } else {
            showMessage(splitMessage, "The split result is hidden until the party size is valid.", "");
        }
    }
}

// Register all event listeners.
addLootButton.addEventListener("click", addLoot);
splitLootButton.addEventListener("click", updateUI);
resetAllButton.addEventListener("click", resetAll);
syncServerButton.addEventListener("click", syncToServer);
loadServerButton.addEventListener("click", loadFromServer);
partySizeInput.addEventListener("input", handlePartySizeInput);
partySizeInput.addEventListener("change", handlePartySizeInput);

// Restore local state first. Server loading happens only when its button is clicked.
restoreState();
updateUI();
