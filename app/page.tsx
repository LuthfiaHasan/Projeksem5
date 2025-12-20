"use client";
import { useState, useEffect } from "react";

type Bubble = {
  id: number;
  size: number;
  left: string;
  top: string;
  opacity: number;
};

// daftar user sederhana di front-end
const USERS = [
  { username: "admin", password: "12345", role: "admin" },
  { username: "kasir", password: "12345", role: "kasir" }, // akun kasir
] as const;

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  // Generate gelembung background
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  useEffect(() => {
    const items: Bubble[] = Array.from({ length: 12 }).map((_, i) => ({
      id: i,
      size: Math.random() * 60 + 40,
      left: `${Math.random() * 100}%`,
      top: `${Math.random() * 100}%`,
      opacity: Math.random() * 0.25 + 0.05,
    }));
    setBubbles(items);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const user = USERS.find(
      (u) => u.username === username && u.password === password
    );

    if (!user) {
      alert("Username atau password salah!");
      return;
    }

    // simpan status login + role
    localStorage.setItem("isLoggedIn", "true");
    localStorage.setItem("username", user.username);
    localStorage.setItem("role", user.role);

    // arahkan sesuai role
    if (user.role === "admin") {
      window.location.href = "/dashboard";
    } else if (user.role === "kasir") {
      window.location.href = "/dashboard/transaksi";
    }
  };

  return (
    <div className="relative h-screen flex items-center justify-center bg-gradient-to-br from-[#1ea0ff] via-[#1b7dff] to-[#1b63ff] overflow-hidden">
      {/* Background bubbles */}
      {bubbles.map((b) => (
        <div
          key={b.id}
          className="absolute rounded-full blur-xl transition"
          style={{
            width: b.size,
            height: b.size,
            left: b.left,
            top: b.top,
            background: "rgba(255,255,255,0.15)",
            opacity: b.opacity,
          }}
        />
      ))}

      {/* Glassmorphism card */}
      <div
        className="relative z-10 w-[420px] px-10 py-10 rounded-2xl
        bg-white/10 backdrop-blur-xl shadow-2xl border border-white/25"
      >
        {/* Title */}
        <h1 className="text-center text-white font-semibold text-2xl tracking-wide">
          ATHARIZ PONSEL
        </h1>
        <p className="text-center text-[#e2ecff] text-sm mt-1 mb-8">
          Inventory Management System
        </p>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-white text-sm">Username</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Masukkan username"
              className="w-full mt-1 px-4 py-2 rounded-lg text-white text-sm 
                bg-white/10 border border-white/30 placeholder-[#d7eaff]
                focus:outline-none focus:ring-2 focus:ring-blue-300"
            />
          </div>

          <div>
            <label className="text-white text-sm">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan password"
              className="w-full mt-1 px-4 py-2 rounded-lg text-white text-sm 
                bg-white/10 border border-white/30 placeholder-[#d7eaff]
                focus:outline-none focus:ring-2 focus:ring-blue-300"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3 text-white font-medium rounded-lg 
              bg-gradient-to-r from-[#38b3ff] to-[#1b63ff]
              shadow-md hover:opacity-90 transition-all mt-3"
          >
            Login
          </button>
        </form>

        
      </div>
      {/* FOOTER */}
<div className="absolute bottom-6 w-full text-center z-10">
  <p className="text-sm text-white/70">
    © {new Date().getFullYear()} Athariz Ponsel
  </p>
  <p className="text-xs text-white/50 mt-1">
    Inventory Management System
  </p>
</div>

    </div>
    
  );
}
