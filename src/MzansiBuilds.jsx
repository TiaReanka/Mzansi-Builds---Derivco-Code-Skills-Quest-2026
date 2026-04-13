/**
 * MzansiBuilds Platform
 * Derivco Code Skills Challenge
 *
 * Architecture decisions (own thinking):
 * - Single-file React SPA: avoids backend dependency, all state managed in-memory + localStorage
 * - Role-based views: auth state gates all features cleanly
 * - Storage abstraction: wraps localStorage so swap to real DB later without refactor
 * - Feed normalisation: projects + milestones merged into one chronological stream
 * - Celebration Wall: only triggers on explicit "Complete" status change
 * - AI companion: used for code scaffolding, not design decisions (those are mine)
 */

import { useState, useEffect, useCallback, useRef } from "react";

// ─── Storage Layer ─────────────────────────────────────────────────────────────
const DB = {
  get: (key, fallback = null) => {
    try {
      const v = localStorage.getItem(`mzansi_${key}`);
      return v ? JSON.parse(v) : fallback;
    } catch { return fallback; }
  },
  set: (key, val) => {
    try { localStorage.setItem(`mzansi_${key}`, JSON.stringify(val)); } catch {}
  },
};

// ─── Seed Data ─────────────────────────────────────────────────────────────────
const SEED_PROJECTS = [
  {
    id: "p1", userId: "u_demo1", authorName: "Sipho Nkosi", authorInitials: "SN",
    title: "AgriConnect — farmer marketplace", description: "Connecting smallholder farmers in KZN to urban buyers via WhatsApp-native ordering.",
    stage: "MVP", supportRequired: ["Frontend dev", "UX feedback"], tags: ["AgriTech", "WhatsApp API"],
    status: "In Progress", createdAt: "2025-03-10T08:00:00Z",
    milestones: [
      { id: "m1", text: "Product requirements locked", createdAt: "2025-03-12T10:00:00Z" },
      { id: "m2", text: "WhatsApp Business API sandbox live", createdAt: "2025-03-20T14:00:00Z" },
    ],
    comments: [
      { id: "c1", userId: "u_demo2", authorName: "Naledi Dlamini", authorInitials: "ND", text: "This is brilliant! I know a few farmers in Midlands who'd love this.", createdAt: "2025-03-13T09:00:00Z" },
    ],
    collaborationRequests: [],
    completedAt: null,
  },
  {
    id: "p2", userId: "u_demo2", authorName: "Naledi Dlamini", authorInitials: "ND",
    title: "TutorZA — peer tutoring platform", description: "Students earning while helping others — matching matric tutors to Grade 8-11 learners across SA.",
    stage: "Prototype", supportRequired: ["Backend dev", "Marketing"], tags: ["EdTech", "Students"],
    status: "Completed", createdAt: "2025-02-01T09:00:00Z",
    milestones: [
      { id: "m3", text: "Landing page launched", createdAt: "2025-02-05T10:00:00Z" },
      { id: "m4", text: "50 tutor sign-ups in first week", createdAt: "2025-02-12T10:00:00Z" },
      { id: "m5", text: "First paid session completed", createdAt: "2025-02-28T10:00:00Z" },
    ],
    comments: [],
    collaborationRequests: [],
    completedAt: "2025-03-01T12:00:00Z",
  },
  {
    id: "p3", userId: "u_demo3", authorName: "Thabo Mokoena", authorInitials: "TM",
    title: "LoadMonitor — loadshedding tracker app", description: "Real-time Eskom schedule notifications with smart reminders 30 min before shedding. Built with React Native.",
    stage: "Idea", supportRequired: ["Co-founder", "iOS dev"], tags: ["UtilityTech", "Eskom", "Mobile"],
    status: "In Progress", createdAt: "2025-03-25T11:00:00Z",
    milestones: [],
    comments: [
      { id: "c2", userId: "u_demo1", authorName: "Sipho Nkosi", authorInitials: "SN", text: "SA needs this yesterday! Happy to collaborate on the backend.", createdAt: "2025-03-26T08:00:00Z" },
    ],
    collaborationRequests: [],
    completedAt: null,
  },
];

const SEED_USERS = [
  { id: "u_demo1", name: "Sipho Nkosi", email: "sipho@demo.co.za", initials: "SN", bio: "Full-stack dev | AgriTech enthusiast | Durban 🌊", joinedAt: "2025-01-01T00:00:00Z" },
  { id: "u_demo2", name: "Naledi Dlamini", email: "naledi@demo.co.za", initials: "ND", bio: "EdTech builder | React & Node | Jo'burg", joinedAt: "2025-01-15T00:00:00Z" },
  { id: "u_demo3", name: "Thabo Mokoena", email: "thabo@demo.co.za", initials: "TM", bio: "Mobile dev | React Native | Cape Town 🏔", joinedAt: "2025-02-01T00:00:00Z" },
];

function initDB() {
  if (!DB.get("seeded")) {
    DB.set("projects", SEED_PROJECTS);
    DB.set("users", SEED_USERS);
    DB.set("seeded", true);
  }
}

// ─── Helpers ───────────────────────────────────────────────────────────────────
const uid = () => Math.random().toString(36).slice(2, 10);
const now = () => new Date().toISOString();
const fmtDate = (iso) => {
  const d = new Date(iso);
  return d.toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });
};
const fmtTime = (iso) => {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return fmtDate(iso);
};
const initials = (name) => name.split(" ").map(p => p[0]).join("").toUpperCase().slice(0, 2);

const STAGES = ["Idea", "Prototype", "MVP", "Beta", "Launched"];
const SUPPORT_OPTIONS = ["Frontend dev", "Backend dev", "UI/UX", "iOS dev", "Android dev", "DevOps", "Marketing", "Co-founder", "Mentorship", "Funding", "QA Testing", "UX feedback"];
const STATUS_OPTIONS = ["In Progress", "Paused", "Completed"];

// ─── Colour helpers ────────────────────────────────────────────────────────────
const stageColor = (s) => ({ Idea: "#1D9E75", Prototype: "#0F6E56", MVP: "#085041", Beta: "#3B6D11", Launched: "#173404" }[s] || "#1D9E75");
const statusBadge = (s) => ({ "In Progress": { bg: "#EAF3DE", color: "#3B6D11", dot: "#639922" }, Paused: { bg: "#F1EFE8", color: "#5F5E5A", dot: "#888780" }, Completed: { bg: "#D8F5E9", color: "#085041", dot: "#1D9E75" } }[s] || {});

// ─── Avatar ────────────────────────────────────────────────────────────────────
function Avatar({ initials: ini, size = 36, bg = "#1D9E75", color = "#fff" }) {
  return (
    <div style={{ width: size, height: size, borderRadius: "50%", background: bg, color, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 600, fontSize: size * 0.36, flexShrink: 0, fontFamily: "'Space Mono', monospace", letterSpacing: "0.5px" }}>
      {ini}
    </div>
  );
}

// ─── Badge ─────────────────────────────────────────────────────────────────────
function Badge({ label, bg = "#EAF3DE", color = "#3B6D11" }) {
  return <span style={{ background: bg, color, fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 20, letterSpacing: "0.5px", textTransform: "uppercase" }}>{label}</span>;
}

// ─── Status Badge ──────────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  const s = statusBadge(status);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, background: s.bg, color: s.color, fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 20, letterSpacing: "0.3px" }}>
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: s.dot, display: "inline-block" }} />
      {status}
    </span>
  );
}

// ─── Input / Textarea ──────────────────────────────────────────────────────────
const inputStyle = { width: "100%", padding: "10px 12px", border: "1.5px solid #e0e0e0", borderRadius: 8, fontSize: 14, fontFamily: "inherit", outline: "none", boxSizing: "border-box", transition: "border-color 0.2s", background: "#fff", color: "#111" };
function Input({ style, ...props }) {
  return <input style={{ ...inputStyle, ...style }} {...props} />;
}
function Textarea({ style, ...props }) {
  return <textarea style={{ ...inputStyle, minHeight: 90, resize: "vertical", lineHeight: 1.5, ...style }} {...props} />;
}

// ─── Button ────────────────────────────────────────────────────────────────────
function Btn({ children, variant = "primary", small, style, ...props }) {
  const base = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: small ? "7px 14px" : "10px 20px", borderRadius: 8, fontWeight: 600, fontSize: small ? 13 : 14, fontFamily: "inherit", cursor: "pointer", border: "none", transition: "all 0.15s", letterSpacing: "0.2px" };
  const variants = {
    primary: { background: "#1D9E75", color: "#fff" },
    outline: { background: "transparent", color: "#1D9E75", border: "1.5px solid #1D9E75" },
    ghost: { background: "transparent", color: "#555", border: "1.5px solid #e0e0e0" },
    danger: { background: "#fff0f0", color: "#c00", border: "1.5px solid #fcc" },
    dark: { background: "#111", color: "#fff" },
  };
  return <button style={{ ...base, ...variants[variant], ...style }} {...props}>{children}</button>;
}

// ─── Card ──────────────────────────────────────────────────────────────────────
function Card({ children, style }) {
  return <div style={{ background: "#fff", border: "1px solid #E8F5EF", borderRadius: 14, padding: "20px 22px", ...style }}>{children}</div>;
}

// ─── Modal ─────────────────────────────────────────────────────────────────────
function Modal({ open, onClose, title, children, width = 540 }) {
  if (!open) return null;
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16 }} onClick={onClose}>
      <div style={{ background: "#fff", borderRadius: 16, padding: "28px 28px 24px", width: "100%", maxWidth: width, maxHeight: "90vh", overflowY: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.2)" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "#111", fontFamily: "'Space Mono', monospace" }}>{title}</h2>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "#999", lineHeight: 1, padding: 4 }}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ─── Section label ─────────────────────────────────────────────────────────────
function SectionLabel({ children }) {
  return <p style={{ fontSize: 11, fontWeight: 700, color: "#1D9E75", letterSpacing: "1.2px", textTransform: "uppercase", margin: "0 0 6px" }}>{children}</p>;
}

// ─── PROJECT CARD ──────────────────────────────────────────────────────────────
function ProjectCard({ project, currentUser, onUpdate, isOwn = false, compact = false }) {
  const [commentText, setCommentText] = useState("");
  const [milestoneText, setMilestoneText] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [showMilestoneInput, setShowMilestoneInput] = useState(false);

  const projects = DB.get("projects", []);

  const save = (updated) => {
    const all = DB.get("projects", []);
    DB.set("projects", all.map(p => p.id === updated.id ? updated : p));
    onUpdate && onUpdate(updated);
  };

  const addComment = () => {
    if (!commentText.trim() || !currentUser) return;
    const updated = {
      ...project,
      comments: [...project.comments, {
        id: uid(), userId: currentUser.id, authorName: currentUser.name,
        authorInitials: currentUser.initials, text: commentText.trim(), createdAt: now()
      }]
    };
    save(updated);
    setCommentText("");
  };

  const addMilestone = () => {
    if (!milestoneText.trim()) return;
    const updated = { ...project, milestones: [...project.milestones, { id: uid(), text: milestoneText.trim(), createdAt: now() }] };
    save(updated);
    setMilestoneText("");
    setShowMilestoneInput(false);
  };

  const raiseHand = () => {
    if (!currentUser) return;
    if (project.collaborationRequests?.some(r => r.userId === currentUser.id)) return;
    const updated = { ...project, collaborationRequests: [...(project.collaborationRequests || []), { id: uid(), userId: currentUser.id, name: currentUser.name, initials: currentUser.initials, createdAt: now() }] };
    save(updated);
  };

  const markComplete = () => {
    const updated = { ...project, status: "Completed", completedAt: now() };
    save(updated);
    onUpdate && onUpdate(updated);
  };

  const alreadyRaised = project.collaborationRequests?.some(r => r.userId === currentUser?.id);
  const s = statusBadge(project.status);

  return (
    <Card style={{ marginBottom: 16 }}>
      {/* Header */}
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 12 }}>
        <Avatar initials={project.authorInitials} bg="#085041" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 700, fontSize: 13, color: "#111" }}>{project.authorName}</span>
            <span style={{ fontSize: 11, color: "#999" }}>{fmtTime(project.createdAt)}</span>
          </div>
          <h3 style={{ margin: "4px 0 6px", fontSize: 17, fontWeight: 700, color: "#111", fontFamily: "'Space Mono', monospace", lineHeight: 1.3 }}>{project.title}</h3>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <StatusBadge status={project.status} />
            <span style={{ background: stageColor(project.stage), color: "#fff", fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 20, letterSpacing: "0.3px" }}>{project.stage}</span>
            {project.tags?.map(t => <Badge key={t} label={t} bg="#F1F8F4" color="#3B6D11" />)}
          </div>
        </div>
      </div>

      <p style={{ margin: "0 0 14px", fontSize: 14, color: "#444", lineHeight: 1.65 }}>{project.description}</p>

      {/* Support chips */}
      {project.supportRequired?.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <SectionLabel>Support needed</SectionLabel>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {project.supportRequired.map(s => <Badge key={s} label={s} bg="#FFF8E1" color="#7A5500" />)}
          </div>
        </div>
      )}

      {/* Milestones */}
      {project.milestones?.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <SectionLabel>Milestones ({project.milestones.length})</SectionLabel>
          <div style={{ borderLeft: "2px solid #E8F5EF", paddingLeft: 12 }}>
            {project.milestones.slice(expanded ? 0 : -2).map(m => (
              <div key={m.id} style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 6 }}>
                <span style={{ color: "#1D9E75", fontSize: 14, marginTop: 1 }}>✓</span>
                <div>
                  <span style={{ fontSize: 13, color: "#222" }}>{m.text}</span>
                  <span style={{ fontSize: 11, color: "#aaa", marginLeft: 8 }}>{fmtDate(m.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add milestone (owner only) */}
      {isOwn && project.status !== "Completed" && (
        <div style={{ marginBottom: 14 }}>
          {showMilestoneInput ? (
            <div style={{ display: "flex", gap: 8 }}>
              <Input placeholder="Describe this milestone..." value={milestoneText} onChange={e => setMilestoneText(e.target.value)} onKeyDown={e => e.key === "Enter" && addMilestone()} style={{ flex: 1 }} />
              <Btn small onClick={addMilestone}>Add</Btn>
              <Btn small variant="ghost" onClick={() => setShowMilestoneInput(false)}>Cancel</Btn>
            </div>
          ) : (
            <Btn small variant="outline" onClick={() => setShowMilestoneInput(true)}>+ Add Milestone</Btn>
          )}
        </div>
      )}

      {/* Mark complete (owner only) */}
      {isOwn && project.status !== "Completed" && (
        <div style={{ marginBottom: 14 }}>
          <Btn small variant="dark" onClick={markComplete}>🏆 Mark as Complete</Btn>
        </div>
      )}

      {/* Actions row */}
      <div style={{ display: "flex", gap: 8, alignItems: "center", borderTop: "1px solid #F0F7F4", paddingTop: 12, marginTop: 8, flexWrap: "wrap" }}>
        <button onClick={() => setExpanded(e => !e)} style={{ background: "none", border: "none", color: "#1D9E75", fontWeight: 600, fontSize: 13, cursor: "pointer", padding: "4px 8px" }}>
          💬 {project.comments.length} {project.comments.length === 1 ? "comment" : "comments"}
        </button>
        {!isOwn && currentUser && project.status !== "Completed" && (
          <button onClick={raiseHand} disabled={alreadyRaised} style={{ background: alreadyRaised ? "#F0F7F4" : "none", border: alreadyRaised ? "none" : "none", color: alreadyRaised ? "#1D9E75" : "#555", fontWeight: 600, fontSize: 13, cursor: alreadyRaised ? "default" : "pointer", padding: "4px 8px", borderRadius: 6 }}>
            🙋 {alreadyRaised ? "Hand raised!" : `Raise hand (${project.collaborationRequests?.length || 0})`}
          </button>
        )}
        {project.collaborationRequests?.length > 0 && isOwn && (
          <span style={{ fontSize: 12, color: "#888" }}>🙋 {project.collaborationRequests.length} collab request{project.collaborationRequests.length !== 1 ? "s" : ""}</span>
        )}
        <button onClick={() => setExpanded(e => !e)} style={{ background: "none", border: "none", color: "#aaa", fontSize: 12, cursor: "pointer", marginLeft: "auto", padding: "4px 8px" }}>
          {expanded ? "▲ Hide" : "▼ Show comments"}
        </button>
      </div>

      {/* Comments section */}
      {expanded && (
        <div style={{ marginTop: 14 }}>
          {project.comments.map(c => (
            <div key={c.id} style={{ display: "flex", gap: 10, marginBottom: 12 }}>
              <Avatar initials={c.authorInitials} size={28} bg="#E8F5EF" color="#085041" />
              <div style={{ background: "#F7FCF9", borderRadius: 10, padding: "8px 12px", flex: 1 }}>
                <span style={{ fontWeight: 600, fontSize: 12, color: "#085041" }}>{c.authorName}</span>
                <span style={{ fontSize: 11, color: "#bbb", marginLeft: 6 }}>{fmtTime(c.createdAt)}</span>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "#333", lineHeight: 1.5 }}>{c.text}</p>
              </div>
            </div>
          ))}
          {currentUser && (
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <Avatar initials={currentUser.initials} size={28} bg="#1D9E75" />
              <div style={{ flex: 1, display: "flex", gap: 8 }}>
                <Input placeholder="Share a thought or encouragement..." value={commentText} onChange={e => setCommentText(e.target.value)} onKeyDown={e => e.key === "Enter" && addComment()} style={{ flex: 1 }} />
                <Btn small onClick={addComment}>Post</Btn>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

// ─── AUTH SCREEN ───────────────────────────────────────────────────────────────
function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", bio: "", password: "" });
  const [error, setError] = useState("");

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const submit = () => {
    setError("");
    const users = DB.get("users", []);
    if (mode === "login") {
      const u = users.find(u => u.email.toLowerCase() === form.email.toLowerCase());
      if (!u) return setError("No account found with that email.");
      DB.set("session", u.id);
      onAuth(u);
    } else {
      if (!form.name.trim() || !form.email.trim()) return setError("Name and email are required.");
      if (users.find(u => u.email.toLowerCase() === form.email.toLowerCase())) return setError("Email already registered.");
      const u = { id: uid(), name: form.name.trim(), email: form.email.trim().toLowerCase(), initials: initials(form.name.trim()), bio: form.bio.trim(), joinedAt: now() };
      DB.set("users", [...users, u]);
      DB.set("session", u.id);
      onAuth(u);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(135deg, #0a1a12 0%, #0F3826 60%, #111 100%)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ width: "100%", maxWidth: 440 }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
            <div style={{ width: 42, height: 42, borderRadius: 12, background: "#1D9E75", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <span style={{ fontSize: 22 }}>🛠</span>
            </div>
            <span style={{ fontSize: 26, fontWeight: 800, color: "#fff", fontFamily: "'Space Mono', monospace", letterSpacing: "-0.5px" }}>MzansiBuilds</span>
          </div>
          <p style={{ color: "#6FCF97", fontSize: 14, margin: 0 }}>Build in public. Grow together. 🇿🇦</p>
        </div>

        <div style={{ background: "#fff", borderRadius: 18, padding: "32px 28px", boxShadow: "0 24px 80px rgba(0,0,0,0.35)" }}>
          {/* Tab switcher */}
          <div style={{ display: "flex", background: "#F4FBF7", borderRadius: 10, padding: 4, marginBottom: 24 }}>
            {[["login", "Sign In"], ["register", "Create Account"]].map(([m, l]) => (
              <button key={m} onClick={() => setMode(m)} style={{ flex: 1, padding: "8px 0", border: "none", borderRadius: 8, fontWeight: 600, fontSize: 14, cursor: "pointer", transition: "all 0.2s", background: mode === m ? "#1D9E75" : "transparent", color: mode === m ? "#fff" : "#555", fontFamily: "inherit" }}>{l}</button>
            ))}
          </div>

          {mode === "register" && (
            <div style={{ marginBottom: 14 }}>
              <SectionLabel>Full name</SectionLabel>
              <Input placeholder="e.g. Sipho Nkosi" value={form.name} onChange={e => set("name", e.target.value)} />
            </div>
          )}
          <div style={{ marginBottom: 14 }}>
            <SectionLabel>Email address</SectionLabel>
            <Input type="email" placeholder="you@example.co.za" value={form.email} onChange={e => set("email", e.target.value)} />
          </div>
          {mode === "register" && (
            <div style={{ marginBottom: 14 }}>
              <SectionLabel>Bio (optional)</SectionLabel>
              <Input placeholder="Full-stack dev | Cape Town | React enthusiast" value={form.bio} onChange={e => set("bio", e.target.value)} />
            </div>
          )}
          {error && <p style={{ color: "#c00", fontSize: 13, margin: "0 0 12px", background: "#fff5f5", padding: "8px 12px", borderRadius: 8 }}>{error}</p>}
          <Btn style={{ width: "100%", marginTop: 4 }} onClick={submit}>{mode === "login" ? "Sign In" : "Create My Account"}</Btn>

          {mode === "login" && (
            <p style={{ fontSize: 12, color: "#aaa", textAlign: "center", marginTop: 14, marginBottom: 0 }}>
              Demo: try <strong>sipho@demo.co.za</strong> or <strong>naledi@demo.co.za</strong>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── NEW PROJECT FORM ──────────────────────────────────────────────────────────
function NewProjectForm({ currentUser, onCreated, onCancel }) {
  const [form, setForm] = useState({ title: "", description: "", stage: "Idea", supportRequired: [], tags: "", status: "In Progress" });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const toggleSupport = (s) => set("supportRequired", form.supportRequired.includes(s) ? form.supportRequired.filter(x => x !== s) : [...form.supportRequired, s]);

  const submit = () => {
    if (!form.title.trim() || !form.description.trim()) return;
    const p = {
      id: uid(), userId: currentUser.id, authorName: currentUser.name, authorInitials: currentUser.initials,
      title: form.title.trim(), description: form.description.trim(), stage: form.stage,
      supportRequired: form.supportRequired, tags: form.tags.split(",").map(t => t.trim()).filter(Boolean),
      status: form.status, createdAt: now(), milestones: [], comments: [], collaborationRequests: [], completedAt: null,
    };
    const all = DB.get("projects", []);
    DB.set("projects", [p, ...all]);
    onCreated(p);
  };

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <SectionLabel>Project title *</SectionLabel>
        <Input placeholder="What are you building?" value={form.title} onChange={e => set("title", e.target.value)} />
      </div>
      <div style={{ marginBottom: 14 }}>
        <SectionLabel>Description *</SectionLabel>
        <Textarea placeholder="What problem does it solve? Who is it for?" value={form.description} onChange={e => set("description", e.target.value)} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
        <div>
          <SectionLabel>Stage</SectionLabel>
          <select value={form.stage} onChange={e => set("stage", e.target.value)} style={{ ...inputStyle }}>
            {STAGES.map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <SectionLabel>Status</SectionLabel>
          <select value={form.status} onChange={e => set("status", e.target.value)} style={{ ...inputStyle }}>
            {STATUS_OPTIONS.map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <div style={{ marginBottom: 14 }}>
        <SectionLabel>Tags (comma separated)</SectionLabel>
        <Input placeholder="e.g. FinTech, React, Mobile" value={form.tags} onChange={e => set("tags", e.target.value)} />
      </div>
      <div style={{ marginBottom: 20 }}>
        <SectionLabel>Support required</SectionLabel>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {SUPPORT_OPTIONS.map(s => (
            <button key={s} onClick={() => toggleSupport(s)} style={{ padding: "5px 12px", borderRadius: 20, border: "1.5px solid", fontSize: 12, fontWeight: 600, cursor: "pointer", transition: "all 0.15s", background: form.supportRequired.includes(s) ? "#1D9E75" : "#fff", borderColor: form.supportRequired.includes(s) ? "#1D9E75" : "#e0e0e0", color: form.supportRequired.includes(s) ? "#fff" : "#555", fontFamily: "inherit" }}>
              {s}
            </button>
          ))}
        </div>
      </div>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <Btn variant="ghost" onClick={onCancel}>Cancel</Btn>
        <Btn onClick={submit} disabled={!form.title.trim() || !form.description.trim()}>Publish Project</Btn>
      </div>
    </div>
  );
}

// ─── CELEBRATION WALL ──────────────────────────────────────────────────────────
function CelebrationWall({ projects, users }) {
  const completed = projects.filter(p => p.status === "Completed").sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));

  return (
    <div>
      <div style={{ textAlign: "center", padding: "32px 0 24px", background: "linear-gradient(135deg, #0a1a12 0%, #0F3826 100%)", borderRadius: 16, marginBottom: 24, position: "relative", overflow: "hidden" }}>
        <div style={{ fontSize: 40, marginBottom: 8 }}>🏆</div>
        <h2 style={{ color: "#fff", margin: "0 0 8px", fontSize: 24, fontFamily: "'Space Mono', monospace", fontWeight: 800 }}>Celebration Wall</h2>
        <p style={{ color: "#6FCF97", margin: 0, fontSize: 14 }}>Builders who shipped in public — South Africa's finest 🇿🇦</p>
        <div style={{ display: "flex", justifyContent: "center", gap: 24, marginTop: 20 }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 28, fontWeight: 800, color: "#fff", fontFamily: "'Space Mono', monospace" }}>{completed.length}</div>
            <div style={{ fontSize: 11, color: "#6FCF97", letterSpacing: "0.8px", textTransform: "uppercase" }}>Projects Shipped</div>
          </div>
          <div style={{ width: 1, background: "rgba(255,255,255,0.1)" }} />
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 28, fontWeight: 800, color: "#fff", fontFamily: "'Space Mono', monospace" }}>{[...new Set(completed.map(p => p.userId))].length}</div>
            <div style={{ fontSize: 11, color: "#6FCF97", letterSpacing: "0.8px", textTransform: "uppercase" }}>Builders</div>
          </div>
        </div>
      </div>

      {completed.length === 0 ? (
        <div style={{ textAlign: "center", padding: "60px 0", color: "#aaa" }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🌱</div>
          <p style={{ fontSize: 16 }}>No completed projects yet. Be the first to ship!</p>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 16 }}>
          {completed.map((p, i) => (
            <div key={p.id} style={{ background: "linear-gradient(135deg, #0F3826 0%, #0a1a12 100%)", borderRadius: 16, padding: "20px 20px 16px", border: "1px solid rgba(29,158,117,0.3)", position: "relative", overflow: "hidden" }}>
              <div style={{ position: "absolute", top: -20, right: -20, fontSize: 80, opacity: 0.06 }}>🏆</div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <Avatar initials={p.authorInitials} size={38} bg="#1D9E75" />
                <div>
                  <div style={{ fontWeight: 700, color: "#fff", fontSize: 13 }}>{p.authorName}</div>
                  <div style={{ fontSize: 11, color: "#6FCF97" }}>Shipped {fmtDate(p.completedAt)}</div>
                </div>
                <div style={{ marginLeft: "auto", fontSize: 20 }}>🎉</div>
              </div>
              <h4 style={{ margin: "0 0 8px", color: "#fff", fontSize: 15, fontFamily: "'Space Mono', monospace", fontWeight: 700, lineHeight: 1.3 }}>{p.title}</h4>
              <p style={{ margin: "0 0 12px", color: "rgba(255,255,255,0.6)", fontSize: 12, lineHeight: 1.5 }}>{p.description.slice(0, 100)}{p.description.length > 100 ? "…" : ""}</p>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {p.tags?.slice(0, 3).map(t => <Badge key={t} label={t} bg="rgba(29,158,117,0.2)" color="#6FCF97" />)}
              </div>
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.08)", display: "flex", gap: 16, fontSize: 11, color: "rgba(255,255,255,0.4)" }}>
                <span>✓ {p.milestones.length} milestones</span>
                <span>💬 {p.comments.length} comments</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── MY PROJECTS (Profile/Dashboard) ──────────────────────────────────────────
function MyProjects({ currentUser, projects, onUpdate, onNewProject }) {
  const myProjects = projects.filter(p => p.userId === currentUser.id);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, fontFamily: "'Space Mono', monospace", fontSize: 20, fontWeight: 800, color: "#111" }}>My Projects</h2>
          <p style={{ margin: "4px 0 0", color: "#888", fontSize: 13 }}>{myProjects.length} project{myProjects.length !== 1 ? "s" : ""} published</p>
        </div>
        <Btn onClick={onNewProject}>+ New Project</Btn>
      </div>

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 24 }}>
        {[
          { label: "Total", value: myProjects.length, icon: "📁" },
          { label: "Active", value: myProjects.filter(p => p.status === "In Progress").length, icon: "🚀" },
          { label: "Shipped", value: myProjects.filter(p => p.status === "Completed").length, icon: "🏆" },
        ].map(s => (
          <div key={s.label} style={{ background: "#F7FCF9", borderRadius: 12, padding: "14px 16px", textAlign: "center", border: "1px solid #E8F5EF" }}>
            <div style={{ fontSize: 22, marginBottom: 4 }}>{s.icon}</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: "#111", fontFamily: "'Space Mono', monospace" }}>{s.value}</div>
            <div style={{ fontSize: 11, color: "#888", textTransform: "uppercase", letterSpacing: "0.6px" }}>{s.label}</div>
          </div>
        ))}
      </div>

      {myProjects.length === 0 ? (
        <Card style={{ textAlign: "center", padding: "48px 24px" }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🛠</div>
          <h3 style={{ margin: "0 0 8px", color: "#111" }}>No projects yet</h3>
          <p style={{ color: "#888", margin: "0 0 20px", fontSize: 14 }}>Start building in public — share what you're working on!</p>
          <Btn onClick={onNewProject}>Create First Project</Btn>
        </Card>
      ) : (
        myProjects.map(p => <ProjectCard key={p.id} project={p} currentUser={currentUser} onUpdate={onUpdate} isOwn />)
      )}
    </div>
  );
}

// ─── LIVE FEED ─────────────────────────────────────────────────────────────────
function LiveFeed({ projects, currentUser, onUpdate }) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const filtered = projects
    .filter(p => filter === "all" || p.status === filter || p.stage === filter)
    .filter(p => !search || p.title.toLowerCase().includes(search.toLowerCase()) || p.description.toLowerCase().includes(search.toLowerCase()) || p.tags?.some(t => t.toLowerCase().includes(search.toLowerCase())))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const FILTERS = [
    { key: "all", label: "All" }, { key: "In Progress", label: "Active" },
    { key: "Completed", label: "Shipped" }, { key: "Idea", label: "Ideas" },
    { key: "MVP", label: "MVP" }, { key: "Launched", label: "Launched" },
  ];

  return (
    <div>
      <div style={{ marginBottom: 18 }}>
        <Input placeholder="🔍  Search projects, tags, tech..." value={search} onChange={e => setSearch(e.target.value)} style={{ marginBottom: 12 }} />
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {FILTERS.map(f => (
            <button key={f.key} onClick={() => setFilter(f.key)} style={{ padding: "6px 14px", borderRadius: 20, border: "1.5px solid", fontSize: 12, fontWeight: 600, cursor: "pointer", transition: "all 0.15s", background: filter === f.key ? "#1D9E75" : "#fff", borderColor: filter === f.key ? "#1D9E75" : "#e0e0e0", color: filter === f.key ? "#fff" : "#555", fontFamily: "inherit" }}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div style={{ textAlign: "center", padding: "48px 0", color: "#aaa" }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>🔍</div>
          <p>No projects match your search.</p>
        </div>
      ) : (
        filtered.map(p => (
          <ProjectCard key={p.id} project={p} currentUser={currentUser} onUpdate={onUpdate} isOwn={currentUser?.id === p.userId} />
        ))
      )}
    </div>
  );
}

// ─── PROFILE VIEW ──────────────────────────────────────────────────────────────
function ProfileView({ currentUser, onLogout }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: currentUser.name, bio: currentUser.bio || "" });

  const save = () => {
    const users = DB.get("users", []);
    const updated = { ...currentUser, name: form.name.trim(), bio: form.bio.trim(), initials: initials(form.name.trim()) };
    DB.set("users", users.map(u => u.id === updated.id ? updated : u));
    setEditing(false);
    window.location.reload();
  };

  return (
    <div>
      <Card style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", gap: 16, alignItems: "flex-start", marginBottom: 16 }}>
          <Avatar initials={currentUser.initials} size={64} bg="#085041" />
          <div style={{ flex: 1 }}>
            {editing ? (
              <>
                <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} style={{ marginBottom: 8 }} />
                <Input placeholder="Your bio..." value={form.bio} onChange={e => setForm(f => ({ ...f, bio: e.target.value }))} />
              </>
            ) : (
              <>
                <h2 style={{ margin: "0 0 4px", fontSize: 20, fontFamily: "'Space Mono', monospace", fontWeight: 800 }}>{currentUser.name}</h2>
                <p style={{ margin: "0 0 4px", color: "#555", fontSize: 13 }}>{currentUser.bio || "No bio yet"}</p>
                <p style={{ margin: 0, color: "#aaa", fontSize: 12 }}>{currentUser.email} · Joined {fmtDate(currentUser.joinedAt)}</p>
              </>
            )}
          </div>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          {editing ? (
            <>
              <Btn small onClick={save}>Save</Btn>
              <Btn small variant="ghost" onClick={() => setEditing(false)}>Cancel</Btn>
            </>
          ) : (
            <Btn small variant="outline" onClick={() => setEditing(true)}>Edit Profile</Btn>
          )}
          <Btn small variant="ghost" style={{ marginLeft: "auto" }} onClick={onLogout}>Sign Out</Btn>
        </div>
      </Card>
    </div>
  );
}

// ─── MAIN APP ──────────────────────────────────────────────────────────────────
export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [projects, setProjects] = useState([]);
  const [tab, setTab] = useState("feed");
  const [showNewProject, setShowNewProject] = useState(false);
  const [notification, setNotification] = useState(null);

  // Load Google Fonts
  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=DM+Sans:wght@400;500;600;700;800&display=swap";
    document.head.appendChild(link);
    document.body.style.fontFamily = "'DM Sans', sans-serif";
    document.body.style.margin = "0";
    document.body.style.background = "#F7FBF8";
  }, []);

  // Init DB and session
  useEffect(() => {
    initDB();
    const sessionId = DB.get("session");
    if (sessionId) {
      const u = DB.get("users", []).find(u => u.id === sessionId);
      if (u) setCurrentUser(u);
    }
    loadProjects();
  }, []);

  const loadProjects = () => setProjects(DB.get("projects", []));

  const handleUpdate = (updated) => {
    const all = DB.get("projects", []);
    DB.set("projects", all.map(p => p.id === updated.id ? updated : p));
    setProjects(DB.get("projects", []));
    if (updated.status === "Completed") {
      showNotif("🎉 Project marked complete! You've been added to the Celebration Wall!");
    }
  };

  const showNotif = (msg) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 4000);
  };

  const handleLogout = () => {
    DB.set("session", null);
    setCurrentUser(null);
  };

  if (!currentUser) return <AuthScreen onAuth={(u) => { setCurrentUser(u); loadProjects(); }} />;

  const NAV = [
    { key: "feed", label: "Live Feed", icon: "📡" },
    { key: "my", label: "My Projects", icon: "🛠" },
    { key: "wall", label: "Celebration Wall", icon: "🏆" },
    { key: "profile", label: "Profile", icon: "👤" },
  ];

  return (
    <div style={{ minHeight: "100vh", background: "#F7FBF8", fontFamily: "'DM Sans', sans-serif" }}>
      {/* Notification */}
      {notification && (
        <div style={{ position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)", background: "#085041", color: "#fff", padding: "12px 20px", borderRadius: 10, zIndex: 2000, fontSize: 14, fontWeight: 600, boxShadow: "0 8px 32px rgba(0,0,0,0.2)", maxWidth: "90vw", textAlign: "center" }}>
          {notification}
        </div>
      )}

      {/* Top nav */}
      <header style={{ background: "#0a1a12", borderBottom: "1px solid rgba(29,158,117,0.15)", position: "sticky", top: 0, zIndex: 100 }}>
        <div style={{ maxWidth: 900, margin: "0 auto", padding: "0 16px", display: "flex", alignItems: "center", height: 56, gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginRight: 16 }}>
            <span style={{ fontSize: 20 }}>🛠</span>
            <span style={{ fontWeight: 800, color: "#fff", fontSize: 16, fontFamily: "'Space Mono', monospace", letterSpacing: "-0.3px" }}>MzansiBuilds</span>
          </div>
          <nav style={{ display: "flex", gap: 2, flex: 1, overflowX: "auto" }}>
            {NAV.map(n => (
              <button key={n.key} onClick={() => setTab(n.key)} style={{ padding: "6px 12px", border: "none", borderRadius: 8, fontWeight: 600, fontSize: 12, cursor: "pointer", transition: "all 0.15s", background: tab === n.key ? "rgba(29,158,117,0.2)" : "transparent", color: tab === n.key ? "#6FCF97" : "rgba(255,255,255,0.5)", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}>
                <span style={{ fontSize: 14 }}>{n.icon}</span>
                <span style={{ display: "none" }}>{n.label}</span>
                <span style={{ fontSize: 11 }}>{n.label.split(" ")[0]}</span>
              </button>
            ))}
          </nav>
          <Btn small onClick={() => setShowNewProject(true)} style={{ marginLeft: 8, whiteSpace: "nowrap" }}>+ New</Btn>
        </div>
      </header>

      {/* Main content */}
      <main style={{ maxWidth: 900, margin: "0 auto", padding: "24px 16px" }}>
        {tab === "feed" && (
          <>
            <div style={{ marginBottom: 20 }}>
              <h1 style={{ margin: "0 0 4px", fontFamily: "'Space Mono', monospace", fontSize: 22, fontWeight: 800, color: "#111" }}>Live Feed 📡</h1>
              <p style={{ margin: 0, color: "#888", fontSize: 14 }}>What South African developers are building right now</p>
            </div>
            <LiveFeed projects={projects} currentUser={currentUser} onUpdate={handleUpdate} />
          </>
        )}
        {tab === "my" && (
          <MyProjects currentUser={currentUser} projects={projects} onUpdate={handleUpdate} onNewProject={() => setShowNewProject(true)} />
        )}
        {tab === "wall" && (
          <CelebrationWall projects={projects} users={DB.get("users", [])} />
        )}
        {tab === "profile" && (
          <>
            <div style={{ marginBottom: 20 }}>
              <h1 style={{ margin: "0 0 4px", fontFamily: "'Space Mono', monospace", fontSize: 22, fontWeight: 800, color: "#111" }}>Profile 👤</h1>
            </div>
            <ProfileView currentUser={currentUser} onLogout={handleLogout} />
            <MyProjects currentUser={currentUser} projects={projects} onUpdate={handleUpdate} onNewProject={() => setShowNewProject(true)} />
          </>
        )}
      </main>

      {/* New project modal */}
      <Modal open={showNewProject} onClose={() => setShowNewProject(false)} title="🛠 Start Building in Public">
        <NewProjectForm
          currentUser={currentUser}
          onCreated={(p) => { setShowNewProject(false); loadProjects(); setTab("feed"); showNotif("🚀 Project published to the live feed!"); }}
          onCancel={() => setShowNewProject(false)}
        />
      </Modal>
    </div>
  );
}
