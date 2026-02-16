/**
 * Global Styles Component
 * Uses styled-components createGlobalStyle for app-wide CSS reset
 * NO CSS files - everything in JavaScript
 */

import { createGlobalStyle } from 'styled-components';

const GlobalStyles = createGlobalStyle`
  /* CSS Reset */
  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }

  /* Body Styles */
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen',
      'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue',
      sans-serif;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    background-color: #ffffff;
    color: #1a202c;
  }

  /* Root Element */
  #root {
    min-height: 100vh;
  }

  /* Smooth Scrolling */
  html {
    scroll-behavior: smooth;
  }

  /* Remove default link styles */
  a {
    text-decoration: none;
    color: inherit;
  }

  /* Remove default button styles */
  button {
    font-family: inherit;
    cursor: pointer;
  }

  /* Remove default list styles */
  ul, ol {
    list-style: none;
  }

  /* Image defaults */
  img {
    max-width: 100%;
    display: block;
  }
`;

export default GlobalStyles;
