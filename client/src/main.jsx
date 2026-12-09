import React, { Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Home from './pages/Home.jsx';
// the admin is a separate download — shoppers never load its code
const Admin = lazy(() => import('./admin/Admin.jsx'));
import ComingSoon from './pages/ComingSoon.jsx';
import ContentPage from './pages/ContentPage.jsx';
import Shop from './pages/Shop.jsx';
import Product from './pages/Product.jsx';
import Cart from './pages/Cart.jsx';
import Wishlist from './pages/Wishlist.jsx';
import OrderDone from './pages/OrderDone.jsx';
import Account from './pages/Account.jsx';
const Checkout = lazy(() => import('./pages/Checkout.jsx'));
import './styles/global.css';
import './styles/shop.css';
import './styles/menu.css';
import './styles/pages.css';
import './styles/content.css';
import './styles/category.css';
import './styles/product.css';
import './styles/mobile.css';
import './styles/speed.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/category/:category" element={<Shop />} />
        <Route path="/product/:slug" element={<Product />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/wishlist" element={<Wishlist />} />
        <Route path="/checkout" element={<Suspense fallback={null}><Checkout /></Suspense>} />
        <Route path="/order/:id" element={<OrderDone />} />
        <Route path="/account" element={<Account />} />
        <Route path="/admin/*" element={<Suspense fallback={null}><Admin /></Suspense>} />
        <Route path="*" element={<ContentPage />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
