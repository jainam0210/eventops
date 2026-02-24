# Component Styling with CSS

This document explains the styling architecture for the Event Management System frontend. All styling is done using **plain CSS** — no CSS-in-JS libraries are used.

## Table of Contents

1. [Styling Approach](#styling-approach)
2. [File Structure](#file-structure)
3. [Global Styles](#global-styles)
4. [Component-Level Styles](#component-level-styles)
5. [Best Practices](#best-practices)

---

## Styling Approach

This project uses **standard CSS files** for all styling needs:

- **Global styles** are defined in `src/styles/global.css` and imported in `main.jsx`
- **Component-specific styles** are in CSS files alongside their components or in the `src/styles/` directory
- CSS classes use **descriptive naming** for readability
- CSS custom properties (variables) are used for consistent theming (colors, spacing, etc.)

### Why Plain CSS?

- **No build-time overhead** — CSS is natively supported by all browsers
- **MERN + CSS only** — the project uses only the MERN stack and CSS, no additional styling libraries
- **Simplicity** — easier to understand and maintain
- **Performance** — no runtime CSS generation

---

## File Structure

```
src/
  styles/
    global.css          # Global resets, variables, base styles
  pages/
    *.jsx               # Page components (import CSS as needed)
  main.jsx              # Entry point — imports global.css
```

---

## Global Styles

`global.css` contains:
- CSS reset / normalization (box-sizing, margin, padding)
- CSS custom properties for theming (colors, fonts, spacing)
- Base typography and body styles
- Utility classes shared across components

---

## Component-Level Styles

Each page/component can have inline styles or import a dedicated CSS file. Styles are scoped by using descriptive class names that match the component name.

---

## Best Practices

1. **Use CSS custom properties** for colors and spacing to maintain consistency
2. **Keep selectors simple** — avoid deep nesting
3. **Mobile-first design** — use `min-width` media queries
4. **No `!important`** unless absolutely necessary
5. **Keep CSS files close to their components** for maintainability
