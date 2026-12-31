import I from "../../shared/icons.js";
import {startSessionMonitor, mergeSessionState} from '../../shared/session-monitor.js';
const login = document.querySelector("#login");

const icon = (body) =>
	`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const userIcon = icon(
	'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
);
const lockIcon = icon(
	'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
);
const eye = icon(
	'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
);
const eyeOff = icon(
	'<path d="M3 3l18 18M10 10a3 3 0 0 0 4 4M6 6c-2 2-4 6-4 6s4 7 10 7c2 0 4-1 5-2M10 5h2c6 0 10 7 10 7s-1 2-3 4"/>',
);
const shield = icon(
	'<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
);
const characters = `<div class="ms-stage" aria-hidden="true"><div class="ms-shadow"></div><div class="ms-float"><div class="ms-cube"><div class="ms-face back"></div><div class="ms-face left"></div><div class="ms-face bottom"></div><div class="ms-mechanism"></div><div class="ms-core"></div><div class="ms-scan"></div><div class="ms-face top"></div><div class="ms-face right"></div><div class="ms-face front"></div></div></div></div>`;

try {
	if (!login) throw Error("Login container #login was not found.");
	const { state, request } = await import("../../shared/account.js");
	if (state.id) {
		await import("../../app/app.js");
		document.body.classList.remove("locked");
		login.remove();
		startSessionMonitor({request, state,
			update(next) {
				mergeSessionState(state, next);
				window.dispatchEvent(new CustomEvent('workspace:account-updated'));
			},
			expired() {window.dispatchEvent(new CustomEvent('workspace:session-expired'));},
		});
	} else {
		const setup = state.setup;
		const externalLogin = state.externalLogin;
		login.classList.add("ms-login");
		login.innerHTML = `<div class="ms-shell"><section class="ms-left"><div class="ms-brand"><span class="ms-logo" id="ms-brand-logo">${I.Warehouse}</span><div>REFRASYNTH<br><span class="ms-muted">Merge System</span></div></div><div><h1 class="ms-title">Your entire business.<br><span class="ms-blue">One powerful platform.</span></h1><p class="ms-copy">Manage your business operations, workflows and departments in one connected workspace.</p>${characters}<p class="ms-reaction">Security core · Standby</p></div>


		<small class="ms-muted ms-copyright" style="display:block; width:100%; text-align:center;">
  <a href="https://github.com/G1thub-05" target="_blank" rel="noopener noreferrer" class="cursor-pointer hover:underline transition-colors" data-rfs-copyright="">© ${new Date().getFullYear()} Mr. Digeshwar. All rights reserved.</a>
</small>

		</section><section class="ms-right"><form class="ms-form"><span class="ms-logo">${lockIcon}</span><h2 class="ms-heading">${setup ? "Set up your administrator" : "Welcome back"}</h2><p class="ms-copy">${setup ? "Create the first account for this local workspace. Use a separate password." : "Sign in to your workspace."}</p><output class="ms-error" role="alert"></output>
    ${setup ? `<label for="ms-name">Full name</label><div class="ms-field">${userIcon}<input id="ms-name" name="name" required maxlength="80" autocomplete="name" placeholder="Enter your full name"></div>` : ""}
    <label for="ms-user">${state.unifiedLogin ? "Username or email" : "Username"}</label><div class="ms-field">${userIcon}<input id="ms-user" name="username" autocomplete="username" required maxlength="${externalLogin ? 254 : 48}" placeholder="${state.unifiedLogin ? "Enter username or email" : "Enter username"}"></div>
    <label for="ms-pass">Password</label><div class="ms-field">${lockIcon}<input id="ms-pass" name="password" autocomplete="${setup ? "new-password" : "current-password"}" type="password" required minlength="${externalLogin ? 1 : 10}" maxlength="${externalLogin ? 256 : 128}" placeholder="Enter password"><button type="button" class="ms-eye" aria-label="Show password" aria-pressed="false">${eye}</button></div>
    ${setup ? `<small class="ms-muted">At least 10 characters</small><label for="ms-confirm">Confirm password</label><div class="ms-field">${lockIcon}<input id="ms-confirm" name="confirm" type="password" autocomplete="new-password" required placeholder="Confirm password"></div>` : ""}
    <button type="submit" class="ms-submit">${setup ? "Create administrator" : "Sign In"} ${I.ArrowRight}</button><div class="ms-secure">${shield} Secure role-based access</div><p class="ms-muted" style="text-align:center;margin-top:12px">${externalLogin ? "Use your workspace credentials." : "Local workspace"}</p></form></section></div>`;
		const logo = new Image();
		logo.alt = "Refrasynth";
		logo.onload = () =>
			login.querySelector("#ms-brand-logo")?.replaceChildren(logo);
		logo.src = "/assets/refrasynth-logo.png";
		const form = login.querySelector("form");
		const pass = form.elements.password;
		const confirm = setup ? form.elements.confirm : null;
		const reaction = login.querySelector(".ms-reaction");
		const toggle = form.querySelector(".ms-eye");
		const output = form.querySelector("output");
		const button = form.querySelector('[type="submit"]');
		let submitting = false;
		const motion = matchMedia("(prefers-reduced-motion: reduce)");
		const cube = login.querySelector(".ms-cube");
		const mechanism = login.querySelector(".ms-mechanism");
		const stage = login.querySelector(".ms-stage");
		const gears = [],
			pins = [];
		const gear = (x, y, d, z, n, axis, ratio) => {
			const el = document.createElement("div");
			el.className = "ms-gear";
			el.style.cssText = `left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px;transform:translateZ(${z}px) ${axis}`;
			const id = `ms-metal-${gears.length}`;
			const points = Array.from({ length: n * 4 }, (_, i) => {
				const a = (i * Math.PI * 2) / (n * 4),
					r = i % 4 === 1 || i % 4 === 2 ? 48 : 40;
				return `${50 + Math.cos(a) * r},${50 + Math.sin(a) * r}`;
			}).join(" ");
			el.innerHTML = `<svg viewBox="0 0 100 100"><defs><linearGradient id="${id}" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".23" stop-color="#8299b2"/><stop offset=".42" stop-color="#f3f7fb"/><stop offset=".65" stop-color="#647e9a"/><stop offset=".85" stop-color="#dce6f0"/><stop offset="1" stop-color="#819bb7"/></linearGradient></defs><polygon points="${points}" fill="#526d8b" transform="translate(0 4)"/><polygon points="${points}" fill="url(#${id})" stroke="#e9f2fa"/><circle cx="50" cy="50" r="34" fill="#526d8b" stroke="#fff"/>${Array.from({ length: 6 }, (_, j) => `<rect x="45" y="18" width="10" height="32" rx="3" fill="url(#${id})" stroke="#dce7f2" transform="rotate(${j * 60} 50 50)"/>`).join("")}<circle cx="50" cy="50" r="16" fill="url(#${id})" stroke="#fff"/><circle cx="50" cy="50" r="8" fill="#3f5d7c" stroke="#dce7f2"/></svg>`;
			mechanism.append(el);
			gears.push({ el, w: el.firstElementChild, z, axis, ratio });
		};
		gear(66, 66, 72, -24, 24, "", 1);
		gear(66, 66, 64, 12, 22, "", -1);
		[
			[29, 30],
			[103, 30],
			[29, 102],
			[103, 102],
		].forEach(([x, y], i) => {
			gear(x, y, 38, -8, 14, "", i % 2 ? 1.6 : -1.6);
			gear(x, y, 28, 24, 10, "", i % 2 ? -2.2 : 2.2);
		});
		gear(66, 66, 98, 0, 28, "rotateY(90deg)", 0.7);
		gear(66, 66, 92, -2, 26, "rotateX(90deg)", -0.8);
		for (let i = 0; i < 4; i++) {
			const e = document.createElement("i");
			e.className = "ms-rail";
			e.style.cssText = `left:15px;top:${i % 2 ? 102 : 26}px;transform:translateZ(${i < 2 ? -30 : 30}px)`;
			mechanism.prepend(e);
		}
		for (let i = 0; i < 8; i++) {
			const a = (i * Math.PI) / 4,
				e = document.createElement("i");
			e.className = "ms-bearing";
			e.style.cssText = `left:${59 + Math.cos(a) * 48}px;top:${59 + Math.sin(a) * 48}px;transform:translateZ(-30px)`;
			mechanism.append(e);
		}
		for (let i = 0; i < 10; i++) {
			const e = document.createElement("i");
			e.className = "ms-pin";
			mechanism.append(e);
			pins.push(e);
		}
		const username = form.elements.username;
		const fields = [username, pass];
		// Realistic water illustration: a damped 1-D spring surface,
		// gravity-relative tilt, translucent depth, caustics and small bubbles.
		// The existing login RAF drives both canvases. No credential data is drawn.
		function createWater(input, green) {
			const field = input.closest(".ms-field");
			field.classList.add("ms-water-ready");
			const layer = document.createElement("span");
			layer.className = "ms-water";
			layer.setAttribute("aria-hidden", "true");
			const canvas = document.createElement("canvas");
			layer.append(canvas);
			field.prepend(layer);
			let ctx;
			try { ctx = canvas.getContext("2d"); } catch {}
			const rgb = green ? "35,157,120" : "45,137,203";
			const count = 45;
			const position = new Float32Array(count);
			const velocity = new Float32Array(count);
			const previous = new Float32Array(count);
			const surface = new Float32Array(count);
			let width = 0, height = 0, dpr = 1;
			let level = 0, target = 0, phase = 0, length = -1;
			let tilt = 0, dirty = true, lastMode = false;
			if (!ctx) layer.classList.add("ms-water-fallback");

			function resize() {
				width = field.clientWidth;
				height = field.clientHeight;
				dpr = Math.min(window.devicePixelRatio || 1, 2);
				if (ctx && width && height) {
					canvas.width = Math.round(width * dpr);
					canvas.height = Math.round(height * dpr);
					ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
				}
				target = Math.min(Math.max(length, 0) / 10, 1) * height * .70;
				dirty = true;
			}
			const observer = typeof ResizeObserver === "function"
				? new ResizeObserver(resize)
				: null;
			if (observer) observer.observe(field);
			else window.addEventListener("resize", resize, { passive: true });
			resize();

			function setLength(next) {
				if (next === length) return;
				const old = length;
				length = next;
				target = Math.min(next / 10, 1) * height * .70;
				// Match the original field rotation without altering it.
				tilt = -Math.min(1.8, next ? .3 + next * .15 : 0);
				field.style.setProperty("--ms-water-level", Math.min(next / 10, 1) * 70 + "%");
				field.classList.toggle("ms-water-filled", next > 0);
				if (next && !motion.matches && width > 0) {
					const j = Math.max(2, Math.min(count - 3,
						Math.floor((42 + Math.min(next, 30) * 8) / width * (count - 1))));
					const impulse = old >= 0 && next < old ? 1.4 : -2.4;
					velocity[j] += impulse;
					velocity[j + 1] += impulse * .45;
				}
				dirty = true;
			}

			function surfacePath(offset = 0) {
				ctx.beginPath();
				ctx.moveTo(0, surface[0] + offset);
				for (let i = 1; i < count - 1; i++) {
					ctx.quadraticCurveTo(i * width / (count - 1), surface[i] + offset,
						(i + .5) * width / (count - 1),
						(surface[i] + surface[i + 1]) / 2 + offset);
				}
				ctx.lineTo(width, surface[count - 1] + offset);
			}

			function draw(seconds, settled) {
				if (!ctx || !width || !height || document.hidden) return;
				if (settled !== lastMode) dirty = true;
				lastMode = settled;
				if (settled && !dirty) return;
				if (!dirty && level < .15 && target === 0) return;
				const step = Math.min(2, Math.max(0, seconds * 60));
				if (settled) {
					level = target;
					position.fill(0);
					velocity.fill(0);
				} else {
					level += (target - level) * (1 - Math.pow(.925, step));
					phase += step * .024;
					previous.set(position);
					for (let i = 0; i < count; i++) {
						velocity[i] += ((previous[Math.max(0, i - 1)] +
							previous[Math.min(count - 1, i + 1)] -
							2 * previous[i]) * .20 - previous[i] * .026) * step;
						velocity[i] *= Math.pow(.94, step);
						position[i] += velocity[i] * step;
					}
				}
				ctx.clearRect(0, 0, width, height);
				dirty = false;
				if (level < .15 && target === 0) {
					level = 0;
					position.fill(0);
					velocity.fill(0);
					return;
				}
				if (level < .15) return;

				const amp = Math.min(level / 8, 1);
				const slopeFactor = motion.matches || login.classList.contains("ms-success")
					? 0 : -Math.tan(tilt * Math.PI / 180);
				for (let i = 0; i < count; i++) {
					const x = i * width / (count - 1);
					// Compensate for field rotation so the surface stays level.
					// Reduced motion uses a level surface because field tilt is disabled.
					const slope = slopeFactor * (x - width / 2);
					const wave = settled ? 0 : position[i] +
						Math.sin(i * .44 + phase) * 1.5 +
						Math.sin(i * .19 - phase * .7) * .9;
					surface[i] = Math.max(0, Math.min(height,
						height - level + (slope + wave) * amp));
				}
				ctx.save();
				surfacePath();
				ctx.lineTo(width, height);
				ctx.lineTo(0, height);
				ctx.closePath();
				ctx.clip();

				const gradient = ctx.createLinearGradient(0, height - level, 0, height);
				gradient.addColorStop(0, `rgba(${rgb},.07)`);
				gradient.addColorStop(.35, `rgba(${rgb},.12)`);
				gradient.addColorStop(.85, `rgba(${rgb},.23)`);
				gradient.addColorStop(1, `rgba(${rgb},.32)`);
				ctx.fillStyle = gradient;
				ctx.fillRect(0, 0, width, height);

				// Paired narrow curves create shimmering caustics, not a white overlay.
				for (let j = 0; j < 6; j++) {
					const x = (j + .5) * width / 6 + Math.sin(phase * .6 + j) * 9;
					ctx.beginPath();
					ctx.moveTo(x - 15, height);
					ctx.bezierCurveTo(x + 12, height - level * .35,
						x - 14, height - level * .55, x + 15, height - level * .9);
					ctx.lineWidth = 1.7;
					ctx.strokeStyle = `rgba(${rgb},.10)`;
					ctx.stroke();
					ctx.beginPath();
					ctx.moveTo(x - 12, height);
					ctx.bezierCurveTo(x + 15, height - level * .35,
						x - 11, height - level * .55, x + 18, height - level * .9);
					ctx.strokeStyle = "rgba(255,255,255,.38)";
					ctx.lineWidth = 1;
					ctx.stroke();
				}
				for (let j = 0; j < 5; j++) {
					const x = (j + .6) * width / 5 + Math.sin(phase + j * 1.7) * 8;
					const y = height - ((phase * (1 + j * .12) + j * 6) % Math.max(level, 1));
					const r = 1.1 + (j % 3) * .35;
					if (y < height - level + 4) continue;
					ctx.beginPath();
					ctx.arc(x, y, r, 0, Math.PI * 2);
					ctx.fillStyle = "rgba(255,255,255,.18)";
					ctx.fill();
					ctx.strokeStyle = `rgba(${rgb},.26)`;
					ctx.lineWidth = .6;
					ctx.stroke();
				}
				ctx.restore();

				// Fine water meniscus; not the old bottom progress underline.
				surfacePath();
				ctx.strokeStyle = `rgba(${rgb},.66)`;
				ctx.lineWidth = .85;
				ctx.stroke();
				surfacePath(1.2);
				ctx.strokeStyle = "rgba(255,255,255,.70)";
				ctx.lineWidth = .75;
				ctx.stroke();
			}

			return {
				setLength,
				draw,
				dispose() {
					observer?.disconnect();
					if (!observer) window.removeEventListener("resize", resize);
				},
			};
		}

		const waterControllers = fields.map((input, i) => {
			const f = input.closest(".ms-field");
			f.classList.add(i ? "ms-password-field" : "ms-user-field");
			f.insertAdjacentHTML(
				"beforeend",
				'<span class="ms-orb" aria-hidden="true"></span>',
			);
			return createWater(input, i === 1);
		});
		function syncWater(input, length = input.value.length) {
			waterControllers[fields.indexOf(input)]?.setLength(length);
		}

		// Magnetic character snap: native input remains the source of truth.
		function installMagneticSnap(input) {
			const wrap = document.createElement("span");
			wrap.className = "ms-snap-wrap";
			input.before(wrap);
			wrap.append(input);
			const layer = document.createElement("span");
			layer.className = "ms-snap-layer";
			layer.setAttribute("aria-hidden", "true");
			wrap.append(layer);
			let timer,
				before = null;
			const clear = () => {
				clearTimeout(timer);
				wrap.classList.remove("ms-snapping");
				layer.replaceChildren();
			};
			input.addEventListener("beforeinput", (e) => {
				before = {
					length: input.value.length,
					start: input.selectionStart,
					end: input.selectionEnd,
					typing: e.inputType === "insertText" && !e.isComposing,
				};
			});
			input.addEventListener("input", (e) => {
				const old = before;
				before = null;
				clear();
				if (
					!old?.typing ||
					e.inputType !== "insertText" ||
					e.isComposing ||
					motion.matches ||
					submitting ||
					input.selectionStart !== input.value.length ||
					old.start !== old.length ||
					old.end !== old.length ||
					input.value.length <= old.length ||
					input.scrollLeft ||
					(input === pass && input.type !== "password")
				)
					return;
				// Never copy the raw password into the visual layer.
				const display =
					input === pass ? "•".repeat(input.value.length) : input.value;
				const prefix = document.createElement("span");
				prefix.textContent = display.slice(0, old.length);
				layer.append(prefix);
				for (const char of display.slice(old.length)) {
					const glyph = document.createElement("span");
					glyph.className = "ms-snap-glyph";
					glyph.textContent = char;
					layer.append(glyph);
				}
				if (layer.scrollWidth > wrap.clientWidth) {
					clear();
					return;
				}
				wrap.classList.add("ms-snapping");
				timer = setTimeout(clear, 330);
			});
			for (const event of [
				"blur",
				"pointerdown",
				"select",
				"scroll",
				"compositionstart",
				"change",
			])
				input.addEventListener(event, clear);
			input.addEventListener("keydown", (e) => {
				if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) clear();
			});
			toggle.addEventListener("click", clear);
			form.addEventListener("submit", clear);
		}
		fields.forEach(installMagneticSnap);

		let previous = 0,
			angle = 0,
			speed = 0,
			last = 0,
			frame = 0;
		function arrange(n, open = false) {
			pins.forEach((e, i) => {
				const a = (i * Math.PI) / 5,
					r = open ? 51 : i < n ? 38 : 53;
				e.style.transform = `translate3d(${Math.cos(a) * r}px,${Math.sin(a) * r}px,${i < n ? 23 : 32}px) rotateZ(${(a * 180) / Math.PI + 90}deg)`;
				e.classList.toggle("engaged", i < n);
			});
			gears.forEach(
				({ el, z, axis }, i) =>
					(el.style.transform = `translateZ(${z + (open ? (i % 2 ? 12 : -12) : 0)}px) ${axis}`),
			);
		}
		function render(t) {
			if (!login.isConnected) {
				waterControllers.forEach((water) => water.dispose());
				frame = 0;
				return;
			}
			const dt = last ? Math.min((t - last) / 1000, 0.05) : 0;
			last = t;
			const settled = motion.matches || login.classList.contains("ms-failed");
			waterControllers.forEach((water) => water.draw(dt, settled));
			const target =
				motion.matches ||
				document.hidden ||
				login.classList.contains("ms-failed")
					? 0
					: login.classList.contains("ms-success")
						? 18
						: submitting
							? 150
							: username.value || pass.value
								? 42
								: 0;
			speed += (target - speed) * (1 - Math.exp(-7 * dt));
			angle = (angle + speed * dt) % 3600;
			gears.forEach(
				({ w, ratio }, i) =>
					(w.style.transform = `rotate(${angle * ratio + i * 13}deg)`),
			);
			frame = requestAnimationFrame(render);
		}
		frame = requestAnimationFrame(render);
		window.addEventListener("pagehide", () => {
			cancelAnimationFrame(frame);
			frame = 0;
		});
		window.addEventListener("pageshow", () => {
			if (!frame) {
				last = 0;
				frame = requestAnimationFrame(render);
			}
		});
		stage.addEventListener("pointermove", (e) => {
			if (motion.matches) return;
			const r = stage.getBoundingClientRect();
			cube.style.transform = `rotateX(${-19 - ((e.clientY - r.top) / r.height - 0.5) * 30}deg) rotateY(${-32 + ((e.clientX - r.left) / r.width - 0.5) * 40}deg)`;
		});
		stage.addEventListener("pointerleave", () => (cube.style.transform = ""));
		function update() {
			if (submitting) return;
			const n = pass.value.length,
				a = !!username.value;
			login.classList.toggle("ms-active", a || n > 0);
			login.classList.toggle("ms-ready", a && n >= 10);
			arrange(Math.min(n, 10));
			fields.forEach((input, i) => {
				const f = input.closest(".ms-field"),
					len = input.value.length;
				syncWater(input, len);
				f.classList.toggle("charging", !!len);
				f.classList.toggle("complete", i === 1 && len >= 10);
				f.style.setProperty(
					"--tilt",
					`${-Math.min(1.8, len ? 0.3 + len * 0.15 : 0)}deg`,
				);
				f.querySelector(".ms-orb").textContent =
					i === 1 && len >= 10 ? "✓" : "";

			});
			if (n >= 10 && previous < 10 && !motion.matches) {
				const f = pass.closest(".ms-field");
				f.animate([{ scale: 1 }, { scale: 1.025 }, { scale: 1 }], {
					duration: 350,
				});
				for (let i = 0; i < 10; i++) {
					const e = document.createElement("i");
					e.className = "ms-spark";
					f.append(e);
					const a = (i * Math.PI) / 5;
					const anim = e.animate(
						[
							{ transform: "translate(0,0)", opacity: 1 },
							{
								transform: `translate(${Math.cos(a) * 28}px,${Math.sin(a) * 23}px)`,
								opacity: 0,
							},
						],
						{ duration: 450 },
					);
					anim.onfinish = () => e.remove();
				}
			}
			previous = n;
			reaction.textContent =
				a && n >= 10
					? "Mechanical core aligned · Ready"
					: n
						? `Locking assembly · ${Math.min(n, 10)} / 10`
						: a
							? "Transmission activated"
							: "Security core · Standby";
		}

		form.addEventListener("input", () => {
			if (submitting) return;
			if (login.classList.contains("ms-failed"))
				button.innerHTML = `${setup ? "Create administrator" : "Sign In"} ${I.ArrowRight}`;
			login.classList.remove("ms-failed");
			output.textContent = "";
			update();
		});
		form.addEventListener("change", update);
		window.addEventListener("pageshow", update);
		update();
		// Autofill may not dispatch input events in every browser.
		let lastLengths = `${username.value.length}:${pass.value.length}`;
		const autofill = setInterval(() => {
			if (!login.isConnected) {
				clearInterval(autofill);
				return;
			}
			const lengths = `${username.value.length}:${pass.value.length}`;
			if (lengths !== lastLengths) {
				lastLengths = lengths;
				if (!submitting && !login.classList.contains("ms-failed")) update();
			}
		}, 250);
		toggle.addEventListener("click", () => {
			pass.type = pass.type === "password" ? "text" : "password";
			const shown = pass.type === "text";
			toggle.innerHTML = shown ? eyeOff : eye;
			toggle.setAttribute(
				"aria-label",
				shown ? "Hide password" : "Show password",
			);
			toggle.setAttribute("aria-pressed", String(shown));
		});
		form.onsubmit = async (e) => {
			e.preventDefault();
			if (submitting) return;
			const data = Object.fromEntries(new FormData(form));
			output.textContent = "";
			login.classList.remove("ms-failed");
			try {
				if (setup && data.password !== data.confirm)
					throw Error("Passwords do not match.");
				submitting = true;
				button.disabled = true;
				login.classList.add("ms-busy");
				reaction.textContent = "Synchronizing transmission…";
				button.textContent = setup ? "Creating administrator…" : "Signing in…";
				delete data.confirm;
				await request(setup ? "setup" : "login", data);
				pass.value = "";
				syncWater(pass);
				if (confirm) confirm.value = "";
				pass.type = "password";
				document.activeElement?.blur();
				login.classList.remove("ms-privacy");
				login.classList.remove("ms-busy");
				login.classList.add("ms-success");
				arrange(10, true);
				reaction.textContent = "Welcome aboard!";
				button.innerHTML = `${icon('<path class="ms-result-mark" d="m5 12 4 4L19 6"/>')} Success!`;
				if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
					await new Promise((resolve) => setTimeout(resolve, 1000));
				location.reload();
			} catch (error) {
				const message = error?.message || "Unable to sign in. Please try again.";
				output.textContent = /^Username(?:, email)? or password incorrect, or account inactive\.$/i.test(message)
					? "Username or password incorrect."
					: message;
				login.classList.remove("ms-busy");
				login.classList.add("ms-failed");
				reaction.textContent = "Oops! Try again.";
				submitting = false;
				button.disabled = false;
				button.innerHTML = `${icon('<path class="ms-result-mark" d="m7 7 10 10M17 7 7 17"/>')} Try again`;
			}
		};
	}
} catch (error) {
	if (login) login.textContent = error?.message || "Unable to load login.";
	else console.error(error);
}
