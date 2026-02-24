# Event Creation Flow — Frontend Documentation

## Overview

The **Create Event Page** (`frontend/src/pages/organizer/CreateEventPage.jsx`) allows organizers to create two distinct event types through a single, unified UI with conditional rendering.

---

## 1. Architecture & State Management

### 1.1 State Structure

The component maintains several pieces of state:

```jsx
// Event type toggle — controls which sections render
const [eventType, setEventType] = useState('normal');

// Common fields (shared by both event types)
const [formData, setFormData] = useState({
  name: '',
  description: '',
  eligibility: '',
  registrationDeadline: '',
  startDate: '',
  endDate: '',
  registrationLimit: '',
  price: '',
});

// Tags are managed separately for easy add/remove
const [tags, setTags] = useState([]);
const [tagInput, setTagInput] = useState('');

// Form Builder fields (normal events only)
const [formFields, setFormFields] = useState([
  { label: '', fieldType: 'text', required: false, options: [] },
]);

// Merchandise items (merchandise events only)
const [merchItems, setMerchItems] = useState([
  { name: '', variants: '', price: '', stock: '' },
]);
const [purchaseLimit, setPurchaseLimit] = useState('');
```

### 1.2 Why Separate Arrays?

The `formFields` and `merchItems` arrays are **not** part of `formData` because:

1. They are **dynamic-length arrays** that grow/shrink as the user adds/removes fields or items.
2. They need index-based updates (`updateFormField(idx, key, value)`) which are cleaner with dedicated state.
3. Keeping them separate avoids deeply nested `setFormData` calls.

---

## 2. Event Type Toggle

The UI uses a **toggle button group** (not a dropdown) for clear visual feedback:

```jsx
<TypeToggleContainer>
  <TypeToggleBtn
    $active={eventType === 'normal'}
    onClick={() => setEventType('normal')}
  >
    🎯 Normal Event
  </TypeToggleBtn>
  <TypeToggleBtn
    $active={eventType === 'merchandise'}
    onClick={() => setEventType('merchandise')}
  >
    🛍️ Merchandise
  </TypeToggleBtn>
</TypeToggleContainer>
```

Switching the type does **not** clear the other type's data — this allows the organizer to toggle back without losing their work.

---

## 3. Conditional Rendering

The type-specific sections are conditionally rendered based on `eventType`:

```jsx
{/* Form Builder — only for normal events */}
{eventType === 'normal' && (
  <>
    <SectionTitle>🛠️ Custom Registration Form Builder</SectionTitle>
    {formFields.map((field, idx) => (
      <FieldRow key={idx}>
        {/* label input, fieldType select, required checkbox */}
      </FieldRow>
    ))}
    <AddBtn onClick={addFormField}>+ Add Field</AddBtn>
  </>
)}

{/* Merchandise Config — only for merchandise events */}
{eventType === 'merchandise' && (
  <>
    <SectionTitle>🛍️ Merchandise Configuration</SectionTitle>
    {merchItems.map((item, idx) => (
      <MerchItemCard key={idx}>
        {/* name, variants, price, stock inputs */}
      </MerchItemCard>
    ))}
    <AddBtn onClick={addMerchItem}>+ Add Item</AddBtn>
  </>
)}
```

---

## 4. Form Builder (Normal Events)

### 4.1 Data Model

Each form field is an object in the `formFields` array:

```javascript
{
  label: "Team Name",    // String: display label
  fieldType: "text",     // Enum: text | number | dropdown | file
  required: false,       // Boolean: is this field mandatory?
  options: []            // String[]: only used when fieldType === 'dropdown'
}
```

### 4.2 Add / Update / Remove

```javascript
// Add a new empty field
const addFormField = () => {
  setFormFields(prev => [...prev, { label: '', fieldType: 'text', required: false, options: [] }]);
};

// Update a specific property of a field at index `idx`
const updateFormField = (idx, key, value) => {
  setFormFields(prev => {
    const copy = [...prev];
    copy[idx] = { ...copy[idx], [key]: value };
    return copy;
  });
};

// Remove a field (minimum 1 field always remains)
const removeFormField = (idx) => {
  if (formFields.length <= 1) return;
  setFormFields(prev => prev.filter((_, i) => i !== idx));
};
```

### 4.3 Dropdown Options

When `fieldType === 'dropdown'`, an additional input appears where the organizer enters comma-separated options:

```jsx
{field.fieldType === 'dropdown' && (
  <SmallInput
    placeholder="Options (comma-separated, e.g. S, M, L, XL)"
    value={field.options.join(', ')}
    onChange={(e) => updateFormField(idx, 'options',
      e.target.value.split(',').map(s => s.trim()).filter(Boolean)
    )}
  />
)}
```

The `options` array is stored as `["S", "M", "L", "XL"]` in state and joined back to a comma-separated string for display.

---

## 5. Merchandise Config (Merchandise Events)

### 5.1 Data Model

Each merchandise item in state:

```javascript
{
  name: "Fest T-Shirt",  // String
  variants: "S, M, L",   // String (comma-separated, split on submit)
  price: "499",           // String (converted to Number on submit)
  stock: "100"            // String (converted to Number on submit)
}
```

**Note:** `variants` is stored as a raw string in state for easy editing. It is split into an array only on submit.

### 5.2 Purchase Limit

A separate `purchaseLimit` state controls the max items per user:

```jsx
<Input
  type="number"
  min="1"
  value={purchaseLimit}
  onChange={(e) => setPurchaseLimit(e.target.value)}
/>
```

---

## 6. Payload Assembly & Submission

On submit, the component assembles a clean JSON payload:

```javascript
const payload = {
  name: formData.name.trim(),
  description: formData.description.trim(),
  type: eventType,
  // ... other common fields
};

if (eventType === 'normal') {
  payload.formSchema = formFields
    .filter(f => f.label.trim())      // skip empty rows
    .map(f => ({
      label: f.label.trim(),
      fieldType: f.fieldType,
      required: f.required,
      options: f.fieldType === 'dropdown' ? f.options : [],
    }));
}

if (eventType === 'merchandise') {
  payload.merchandiseConfig = {
    items: merchItems
      .filter(m => m.name.trim())
      .map(m => ({
        name: m.name.trim(),
        variants: m.variants.split(',').map(v => v.trim()).filter(Boolean),
        price: Number(m.price),
        stock: Number(m.stock),
      })),
  };
  if (purchaseLimit) payload.merchandiseConfig.purchaseLimit = Number(purchaseLimit);
}

await eventsAPI.create(payload);  // POST /api/events
```

---

## 7. Validation

Client-side validation runs before API call:

| Rule | Message |
|------|---------|
| Name empty | "Event name is required" |
| Description empty | "Description is required" |
| startDate > endDate | "End date must be after start date" |
| Normal: no fields with labels | "Add at least one form field with a label" |
| Normal: dropdown without options | "Dropdown \\"X\\" needs at least one option" |
| Merch: no items with names | "Add at least one merchandise item" |
| Merch: item missing price/stock | "Item \\"X\\" needs a valid price/stock" |

Server-side validation (in `eventController.js`) mirrors these checks, plus Mongoose schema validation as a final layer.

---

## 8. Tags Input

Tags use a controlled input with `onKeyDown` handler:

```javascript
const handleAddTag = (e) => {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    const val = tagInput.trim();
    if (val && !tags.includes(val)) setTags(prev => [...prev, val]);
    setTagInput('');
  }
};
```

Tags are rendered as removable chips. Duplicates are prevented.

---

## 9. CSS Styling

All styling uses plain CSS classes. Key UI elements:

| Component | Purpose |
|-----------|---------|
| `TypeToggleBtn` | Active/inactive toggle with gradient |
| `FieldRow` | Bordered card for each form-builder field |
| `FieldIndex` | Numbered circle badge |
| `MerchItemCard` | Card container for each merchandise item |
| `AddBtn` | Dashed-border "add" button |
| `SubmitBtn` | Gradient submit with loading spinner |
| `Tag` | Removable tag chip |

---

## 10. File Structure

```
frontend/src/pages/organizer/
  └── CreateEventPage.jsx    ← This component
frontend/src/services/
  └── api.js                 ← eventsAPI.create() calls POST /api/events
```
