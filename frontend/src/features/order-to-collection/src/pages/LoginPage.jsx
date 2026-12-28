import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
	Lock,
	User,
	Eye,
	EyeOff,
	ArrowRight,
	ShieldCheck,
	AlertCircle,
	LoaderCircle,
} from "lucide-react";

const characters = [
	{
		body: (
			<rect
				x="22"
				y="25"
				width="85"
				height="175"
				rx="14"
				fill="#2563eb"
				transform="rotate(-7 65 110)"
			/>
		),
		eyes: [
			[53, 68],
			[82, 68],
		],
		mouth: "M57 92Q67 104 77 92",
		sad: [67, 97],
		hands: "M28 135L53 68M99 135L82 68",
		color: "#1748ad",
	},
	{
		body: (
			<rect x="113" y="92" width="76" height="108" rx="36" fill="#fbbf24" />
		),
		eyes: [
			[137, 125],
			[163, 125],
		],
		mouth: "M141 147Q150 157 159 147",
		sad: [150, 150],
		hands: "M118 171L137 125M183 171L163 125",
		color: "#e5a314",
	},
	{
		body: <path d="M197 200V96a50 50 0 0 1 100 0v104z" fill="#9fc6ff" />,
		eyes: [
			[231, 100],
			[263, 100],
		],
		mouth: "M236 125Q247 137 258 125",
		sad: [247, 128],
		hands: "M204 166L231 100M290 166L263 100",
		color: "#79a9ee",
	},
];

export default function LoginPage() {
	const [username, setUsername] = useState("");
	const [password, setPassword] = useState("");
	const [showPassword, setShowPassword] = useState(false);
	const [error, setError] = useState("");
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [focus, setFocus] = useState("idle");
	const [success, setSuccess] = useState(false);
	const root = useRef(null);
	const busy = useRef(false);
	const timer = useRef(null);
	const { login } = useAuth();
	const navigate = useNavigate();
	const privacy = focus === "password" || showPassword;
	useEffect(() => () => clearTimeout(timer.current), []);

	function trackPointer(event) {
		if (
			privacy ||
			error ||
			success ||
			window.matchMedia("(prefers-reduced-motion: reduce)").matches
		)
			return;
		root.current?.querySelectorAll(".merge-pupil").forEach((el) => {
			const b = el.parentElement.getBoundingClientRect();
			const dx = event.clientX - b.left - b.width / 2;
			const dy = event.clientY - b.top - b.height / 2;
			const a = Math.atan2(dy, dx);
			el.style.transform = `translate(${Math.cos(a) * 3}px, ${Math.sin(a) * 3}px)`;
		});
	}
	async function handleSubmit(e) {
		e.preventDefault();
		if (busy.current) return;
		setError("");
		if (!username.trim() || !password.trim()) {
			setError("Please enter both Username and Password.");
			return;
		}
		busy.current = true;
		setIsSubmitting(true);
		setFocus("idle");
		setShowPassword(false);
		try {
			const res = await login(username.trim(), password);
			if (res.success) {
				setSuccess(true);
				timer.current = setTimeout(
					() => navigate("/dashboard", { replace: true }),
					650,
				);
			} else {
				setError(res.message || "Login failed. Please verify credentials.");
			}
		} catch {
			setError("Unable to sign in. Please try again.");
		} finally {
			busy.current = false;
			setIsSubmitting(false);
		}
	}
	const reaction = success
		? "Welcome aboard!"
		: error
			? "Oops! Try again."
			: privacy
				? "No peeking at your password!"
				: focus === "username"
					? "Hey! What's your username?"
					: "Move your cursor. We’re watching!";

	return (
		<div
			ref={root}
			onPointerMove={trackPointer}
			className={`merge-login ${privacy ? "merge-private" : ""} ${error ? "merge-error" : ""} ${success ? "merge-success" : ""}`}
		>
			<style>{`
        .merge-login, .merge-login * {box-sizing:border-box;}
        .merge-login {min-height:100vh;min-height:100dvh;display:grid;grid-template-columns:1fr 1fr;background:var(--theme-surface);color:var(--theme-text);font-family:Inter,Arial,sans-serif;}
        .merge-login .merge-left {padding:clamp(24px,5vw,76px);background:radial-gradient(circle at 20% 20%,var(--theme-surface),transparent 55%),linear-gradient(145deg,var(--theme-wash),var(--theme-tint));display:flex;flex-direction:column;justify-content:space-between;gap:30px;}
        .merge-login .merge-brand {display:flex;align-items:center;gap:12px;font-size:17px;font-weight:750;letter-spacing:.3px;}
        .merge-login .merge-logo {width:48px;height:48px;border:1px solid var(--theme-border);border-radius:12px;background:var(--theme-surface);display:grid;place-items:center;padding:7px;color:#1262d6;flex-shrink:0;}
        .merge-login .merge-logo img {width:100%;height:100%;object-fit:contain;}
        .merge-login small {display:block;font-size:12px;color:var(--theme-muted);font-weight:500;letter-spacing:0;}
        .merge-login .merge-story {width:100%;max-width:560px;margin:auto 0;}
        .merge-login h1 {font-size:clamp(28px,3.5vw,52px);line-height:1.14;letter-spacing:-1.4px;margin:0 0 15px;font-weight:750;color:var(--theme-text);}
        .merge-login h1 span {color:var(--theme-link);}
        .merge-login p {font-size:14px;color:var(--theme-muted);line-height:1.6;margin:0;}
        .merge-login .merge-characters {width:100%;display:block;max-width:460px;height:auto;margin:24px auto 4px;overflow:visible;}
        .merge-login .merge-reaction {text-align:center;font-size:12px;color:#2563eb;min-height:24px;}
        .merge-login .merge-right {display:flex;align-items:center;justify-content:center;padding:32px clamp(20px,5vw,72px);background:radial-gradient(ellipse at 100% 0%,var(--theme-wash),transparent 60%);}
        .merge-login .merge-card {width:100%;max-width:410px;background:color-mix(in srgb, var(--theme-surface) 88%, transparent);border:1px solid var(--theme-border);border-radius:20px;padding:36px;box-shadow:0 18px 55px rgba(40,82,145,.09);backdrop-filter:blur(12px);}
        .merge-login h2 {font-size:29px;letter-spacing:-.8px;line-height:1.2;margin:18px 0 6px;font-weight:750;color:var(--theme-text);}
        .merge-login label {display:block;font-size:13px;font-weight:600;color:var(--theme-text);margin:22px 0 8px;}
        .merge-login .merge-field {display:flex;align-items:center;gap:10px;height:46px;border:1px solid var(--theme-border);border-radius:9px;background:var(--theme-wash);padding:0 12px;color:var(--theme-muted);}
        .merge-login .merge-field:focus-within {border-color:#2563eb;box-shadow:0 0 0 3px #dbeafe;background:var(--theme-surface);}
        .merge-login .merge-field input {flex:1;width:100%;min-width:0;height:100%;padding:0!important;margin:0!important;background:transparent!important;border:0!important;border-radius:0!important;outline:0!important;box-shadow:none!important;color:var(--theme-text);font:inherit;font-size:14px;}
        .merge-login .merge-field input::placeholder {color:var(--theme-muted);}
        .merge-login .merge-eye {display:grid;place-items:center;flex-shrink:0;width:28px;height:30px;padding:0!important;background:transparent!important;border:0!important;box-shadow:none!important;color:var(--theme-muted);cursor:pointer;}
        .merge-login .merge-submit {width:100%;height:46px;margin-top:24px;display:flex;align-items:center;justify-content:center;gap:9px;border:1px solid #1262d6!important;border-radius:9px;background:#1262d6!important;color:#fff;font-size:14px;font-weight:650;cursor:pointer;box-shadow:0 5px 12px var(--theme-link)25;}
        .merge-login .merge-submit:hover {background:#094eb5!important;}
        .merge-login .merge-submit:disabled {opacity:.65;cursor:wait;}
        .merge-login .merge-eye:focus-visible,.merge-login .merge-submit:focus-visible {outline:2px solid #2563eb;outline-offset:3px;}
        .merge-login .merge-secure {display:flex;align-items:center;justify-content:center;gap:6px;margin-top:25px;font-size:12px;color:var(--theme-muted);}
        .merge-login .merge-notice {display:flex;gap:8px;align-items:flex-start;background:var(--theme-danger-soft);border:1px solid var(--theme-danger-soft);color:var(--theme-danger);border-radius:8px;padding:10px;margin-top:16px;font-size:13px;overflow-wrap:anywhere;}
        .merge-login .merge-character {transform-box:fill-box;transform-origin:bottom center;animation:merge-float 4s ease-in-out infinite;}
        .merge-login .merge-character:nth-of-type(2) {animation-delay:-1s;}
        .merge-login .merge-character:nth-of-type(3) {animation-delay:-2s;}
        .merge-login .merge-pupil {transition:transform .1s ease-out;}
        .merge-login .merge-hand,.merge-login .merge-closed {opacity:0;transition:opacity .2s;}
        .merge-login.merge-private .merge-hand,.merge-login.merge-private .merge-closed {opacity:1;}
        .merge-login.merge-private .merge-eyes {opacity:0;}
        .merge-login.merge-private .merge-character {animation-play-state:paused;}
        .merge-login .merge-sad {display:none;}
        .merge-login.merge-error .merge-smile {display:none;}
        .merge-login.merge-error .merge-sad {display:block;}
        .merge-login.merge-error .merge-characters {animation:merge-shake .4s;}
        .merge-login.merge-success .merge-character {animation:merge-jump .5s ease-in-out;}
        .merge-login .merge-spinner {animation:merge-spin .8s linear infinite;}
        @keyframes merge-float {0%,100%{transform:translateY(0) rotate(-1deg)}50%{transform:translateY(-5px) rotate(1deg)}}
        @keyframes merge-shake {25%,75%{transform:translateX(-4px)}50%{transform:translateX(4px)}}
        @keyframes merge-jump {50%{transform:translateY(-15px)}}
        @keyframes merge-spin {to{transform:rotate(360deg)}}
        @media(max-width:760px){.merge-login{grid-template-columns:1fr}.merge-login .merge-left{padding:25px;gap:16px}.merge-login .merge-story{max-width:none}.merge-login .merge-characters{max-width:240px;margin:12px auto 0}.merge-login .merge-copyright{display:none}.merge-login .merge-right{padding:24px 18px 36px}.merge-login .merge-card{padding:26px;max-width:460px}}
        @media(prefers-reduced-motion:reduce){.merge-login *{animation:none!important;transition:none!important}}
      `}</style>
			<div className="merge-left">
				<div className="merge-brand">
					<div className="merge-logo">
						<img src="/icons.png" alt="Refrasynth" />
					</div>
					<div>
						REFRASYNTH<small>Merge System</small>
					</div>
				</div>
				<div className="merge-story">
					<h1>
						Your entire business.
						<br />
						<span>One powerful platform.</span>
					</h1>
					<p>
						Manage your business operations, workflows and departments in one
						connected workspace.
					</p>
					<svg
						className="merge-characters"
						viewBox="0 0 320 220"
						aria-hidden="true"
					>
						<ellipse cx="160" cy="207" rx="140" ry="9" fill="#c9dcef" />
						{characters.map((c, i) => (
							<g className="merge-character" key={i}>
								{c.body}
								<g className="merge-eyes">
									{c.eyes.map(([x, y]) => (
										<g key={x}>
											<ellipse cx={x} cy={y} rx="11" ry="14" fill="white" />
											<circle
												className="merge-pupil"
												cx={x}
												cy={y}
												r="5"
												fill="#10243e"
											/>
										</g>
									))}
								</g>
								<path
									className="merge-smile"
									d={c.mouth}
									stroke="#10243e"
									strokeWidth="3"
									fill="none"
									strokeLinecap="round"
								/>
								<ellipse
									className="merge-sad"
									cx={c.sad[0]}
									cy={c.sad[1]}
									rx="6"
									ry="9"
									fill="#10243e"
								/>
								<g className="merge-closed">
									{c.eyes.map(([x, y]) => (
										<path
											key={x}
											d={`M${x - 9} ${y}q9 6 18 0`}
											stroke="#10243e"
											strokeWidth="3"
											fill="none"
										/>
									))}
								</g>
								<path
									className="merge-hand"
									d={c.hands}
									stroke={c.color}
									strokeWidth="20"
									strokeLinecap="round"
									fill="none"
								/>
							</g>
						))}
					</svg>
					<p className="merge-reaction" aria-hidden="true">
						{reaction}
					</p>
				</div>
				<small className="merge-copyright" style="display:block; width:100%; text-align:center;">
					<a href="https://github.com/G1thub-05" target="_blank" rel="noopener noreferrer" className="cursor-pointer hover:underline transition-colors" data-rfs-copyright="">© {new Date().getFullYear()} Mr. Digeshwar. All rights reserved.</a>
				</small>
			</div>
			<div className="merge-right">
				<form className="merge-card" onSubmit={handleSubmit}>
					<div className="merge-logo">
						<Lock size={23} />
					</div>
					<h2>Welcome back</h2>
					<p>Sign in to access your workspace.</p>
					{error && (
						<div className="merge-notice" role="alert">
							<AlertCircle size={17} style={{ flexShrink: 0 }} />
							<span>{error}</span>
						</div>
					)}
					<label htmlFor="merge-username">Username</label>
					<div className="merge-field">
						<User size={18} style={{ flexShrink: 0 }} />
						<input
							id="merge-username"
							name="username"
							type="text"
							autoComplete="username"
							placeholder="Enter username"
							value={username}
							onChange={(e) => {
								setUsername(e.target.value);
								setError("");
							}}
							onFocus={() => setFocus("username")}
							onBlur={() => setFocus("idle")}
							required
							disabled={isSubmitting || success}
						/>
					</div>
					<label htmlFor="merge-password">Password</label>
					<div className="merge-field">
						<Lock size={18} style={{ flexShrink: 0 }} />
						<input
							id="merge-password"
							name="password"
							type={showPassword ? "text" : "password"}
							autoComplete="current-password"
							placeholder="Enter password"
							value={password}
							onChange={(e) => {
								setPassword(e.target.value);
								setError("");
							}}
							onFocus={() => setFocus("password")}
							onBlur={() => setFocus("idle")}
							required
							disabled={isSubmitting || success}
						/>
						<button
							type="button"
							className="merge-eye"
							aria-label={showPassword ? "Hide password" : "Show password"}
							aria-pressed={showPassword}
							onClick={() => setShowPassword((v) => !v)}
							disabled={isSubmitting || success}
						>
							{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
						</button>
					</div>
					<button
						className="merge-submit"
						type="submit"
						disabled={isSubmitting || success}
					>
						{isSubmitting ? (
							<>
								<LoaderCircle className="merge-spinner" size={18} />
								Signing In...
							</>
						) : success ? (
							<>Welcome aboard!</>
						) : (
							<>
								Sign In
								<ArrowRight size={18} />
							</>
						)}
					</button>
					<div className="merge-secure">
						<ShieldCheck size={16} color="#15803d" />
						Secure role-based access
					</div>
				</form>
			</div>
		</div>
	);
}
