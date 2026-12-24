import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import "./index.css";
import { AuthProvider } from "./context/AuthContext";
import { FeedProvider } from "./context/FeedContext";
import Layout from "./components/Layout";
import RequireAuth from "./components/RequireAuth";
import Home from "./pages/Home";
import Predictions from "./pages/Predictions";
import WeeklyPicks from "./pages/WeeklyPicks";
import TrackRecord from "./pages/TrackRecord";
import MatchDetail from "./pages/MatchDetail";
import Plans from "./pages/Plans";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Account from "./pages/Account";
import About from "./pages/About";
import NotFound from "./pages/NotFound";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <FeedProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="predictions" element={<Predictions />} />
            <Route path="weekly-picks" element={<WeeklyPicks />} />
            <Route path="track-record" element={<TrackRecord />} />
            <Route path="match/:id" element={<MatchDetail />} />
            <Route path="plans" element={<Plans />} />
            <Route path="pricing" element={<Navigate to="/plans" replace />} />
            <Route path="news" element={<Navigate to="/" replace />} />
            <Route path="about" element={<About />} />
            <Route path="login" element={<Login />} />
            <Route path="register" element={<Register />} />
            <Route
              path="account"
              element={
                <RequireAuth>
                  <Account />
                </RequireAuth>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
        </FeedProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
