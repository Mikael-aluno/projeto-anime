(() => {
    const profilesKey = "otakuExpertProfiles";
    const activeProfileKey = "otakuExpertActiveProfile";
    const migrationKey = "otakuExpertAchievementsMigrated";
    const passwordIterations = 310000;
    let currentProfile = null;
    let createAccount = true;
    let blockedContent = [];
    const verifiedProfiles = new Set();

    function normalizeNickname(nickname) {
        return nickname.normalize("NFKC").trim().toLocaleLowerCase("pt-BR");
    }

    function readProfiles() {
        const saved = JSON.parse(localStorage.getItem(profilesKey) || "{}");
        if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
            throw new Error("Os perfis salvos neste navegador estão inválidos.");
        }
        return Object.assign(Object.create(null), saved);
    }

    function bytesToHex(bytes) {
        return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
    }

    function hexToBytes(hex) {
        return new Uint8Array(hex.match(/.{2}/g).map(byte => parseInt(byte, 16)));
    }

    async function hashPassword(password, salt) {
        const key = await window.crypto.subtle.importKey(
            "raw",
            new TextEncoder().encode(password),
            "PBKDF2",
            false,
            ["deriveBits"]
        );
        const bits = await window.crypto.subtle.deriveBits({
            name: "PBKDF2",
            salt,
            iterations: passwordIterations,
            hash: "SHA-256"
        }, key, 256);
        return new Uint8Array(bits);
    }

    function hashesMatch(first, second) {
        if (first.length !== second.length) return false;
        let difference = 0;
        for (let index = 0; index < first.length; index++) {
            difference |= first[index] ^ second[index];
        }
        return difference === 0;
    }

    async function verifyCredentials(nickname, password) {
        if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(nickname)) return null;
        if (!window.crypto || !window.crypto.subtle || typeof TextEncoder === "undefined") {
            throw new Error("Este navegador não oferece verificação segura de senha.");
        }

        const profiles = readProfiles();
        const profile = profiles[normalizeNickname(nickname)];
        if (!profile || !profile.salt || !profile.passwordHash) return null;

        const submittedHash = await hashPassword(password, hexToBytes(profile.salt));
        if (!hashesMatch(submittedHash, hexToBytes(profile.passwordHash))) return null;

        const verified = { id: profile.id, nickname: profile.nickname };
        verifiedProfiles.add(profile.id);
        return verified;
    }

    function setMessage(message, isError) {
        const messageElement = document.getElementById("profileMessage");
        messageElement.textContent = message;
        messageElement.className = `mt-4 min-h-5 text-sm ${isError ? "text-rose-300" : "text-indigo-300"}`;
        messageElement.setAttribute("role", isError ? "alert" : "status");
    }

    function setBusy(busy) {
        document.getElementById("profileSubmit").disabled = busy;
        document.getElementById("profileToggle").disabled = busy;
        document.getElementById("profileSubmit").textContent = busy ? "Aguarde..." : (createAccount ? "Criar perfil" : "Entrar");
    }

    function showAccountMode(isCreate) {
        createAccount = isCreate;
        document.getElementById("profileTitle").textContent = isCreate ? "Crie seu perfil" : "Entre no seu perfil";
        document.getElementById("profileSubmit").textContent = isCreate ? "Criar perfil" : "Entrar";
        document.getElementById("profileToggle").textContent = isCreate ? "Já tenho um perfil" : "Criar novo perfil";
        document.getElementById("profilePassword").autocomplete = isCreate ? "new-password" : "current-password";
        setMessage("", false);
    }

    function authenticate(account) {
        currentProfile = { id: account.id, nickname: account.nickname };
        try {
            sessionStorage.setItem(activeProfileKey, account.id);
        } catch (error) {
            console.error("Não foi possível manter a sessão do perfil:", error);
            currentProfile = null;
            setMessage("O navegador bloqueou a sessão. Permita o armazenamento local e tente novamente.", true);
            return;
        }

        verifiedProfiles.add(account.id);
        document.getElementById("profileGate").classList.add("hidden");
        document.getElementById("profileBadge").classList.remove("hidden");
        document.getElementById("profileBadgeName").textContent = account.nickname;
        blockedContent.forEach(element => { element.inert = false; });
        blockedContent = [];
        document.dispatchEvent(new CustomEvent("gameprofile:authenticated", { detail: currentProfile }));
    }

    async function submitProfile(event) {
        event.preventDefault();
        const nickname = document.getElementById("profileNickname").value.trim();
        const password = document.getElementById("profilePassword").value;
        const nicknameKey = normalizeNickname(nickname);

        if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(nickname)) {
            setMessage("O nick deve ter de 3 a 20 caracteres: letras, números, _ ou -.", true);
            return;
        }
        if (password.length < 8) {
            setMessage("A senha precisa ter pelo menos 8 caracteres.", true);
            return;
        }
        if (!window.crypto || !window.crypto.subtle || typeof TextEncoder === "undefined") {
            setMessage("Este navegador não oferece armazenamento seguro de senha. Acesse por HTTPS ou localhost.", true);
            return;
        }

        setBusy(true);
        setMessage(createAccount ? "Criando seu perfil com segurança..." : "Verificando seus dados...", false);

        try {
            const profiles = readProfiles();
            const existing = Object.prototype.hasOwnProperty.call(profiles, nicknameKey)
                ? profiles[nicknameKey]
                : null;

            if (createAccount) {
                if (existing) {
                    setMessage("Esse nick já está cadastrado neste dispositivo.", true);
                    return;
                }

                const salt = window.crypto.getRandomValues(new Uint8Array(16));
                const passwordHash = await hashPassword(password, salt);
                const account = {
                    id: typeof window.crypto.randomUUID === "function"
                        ? window.crypto.randomUUID()
                        : bytesToHex(window.crypto.getRandomValues(new Uint8Array(16))),
                    nickname,
                    salt: bytesToHex(salt),
                    passwordHash: bytesToHex(passwordHash)
                };
                profiles[nicknameKey] = account;
                localStorage.setItem(profilesKey, JSON.stringify(profiles));
                authenticate(account);
                return;
            }

            if (!existing || !existing.salt || !existing.passwordHash) {
                setMessage("Nick ou senha incorretos.", true);
                return;
            }

            const verified = await verifyCredentials(nickname, password);
            if (!verified) {
                setMessage("Nick ou senha incorretos.", true);
                return;
            }
            authenticate(verified);
        } catch (error) {
            console.error("Não foi possível autenticar o perfil:", error);
            setMessage("Não foi possível salvar ou acessar o perfil neste navegador.", true);
        } finally {
            setBusy(false);
        }
    }

    function logout() {
        try {
            sessionStorage.removeItem(activeProfileKey);
            window.location.reload();
        } catch (error) {
            console.error("Não foi possível encerrar a sessão:", error);
            setMessage("Não foi possível sair do perfil neste navegador.", true);
        }
    }

    function mount() {
        const gate = document.createElement("section");
        gate.id = "profileGate";
        gate.className = "fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/95 p-4 backdrop-blur-md";
        gate.setAttribute("role", "dialog");
        gate.setAttribute("aria-modal", "true");
        gate.setAttribute("aria-labelledby", "profileTitle");
        gate.innerHTML = `
            <div class="my-auto w-full max-w-md rounded-3xl border border-indigo-700/50 bg-slate-900 p-6 shadow-2xl sm:p-8">
                <div class="mb-6 text-center">
                    <div class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-yellow-400/40 bg-yellow-400/10 text-3xl text-yellow-300">
                        <i class="fa-solid fa-user-astronaut" aria-hidden="true"></i>
                    </div>
                    <p class="text-xs font-bold uppercase tracking-[0.3em] text-cyan-300">Otaku Expert</p>
                    <h1 id="profileTitle" class="mt-2 font-arcade text-xl font-black text-white">Crie seu perfil</h1>
                    <p class="mt-2 text-sm text-indigo-200">Use seu nick e senha para guardar suas conquistas neste dispositivo.</p>
                </div>
                <form id="profileForm" class="space-y-4">
                    <div>
                        <label for="profileNickname" class="mb-1 block text-sm font-semibold text-indigo-100">Nick</label>
                        <input id="profileNickname" name="nickname" type="text" minlength="3" maxlength="20" autocomplete="username" required class="w-full rounded-xl border border-indigo-700/60 bg-slate-950 px-4 py-3 text-white outline-none focus:border-cyan-400">
                    </div>
                    <div>
                        <label for="profilePassword" class="mb-1 block text-sm font-semibold text-indigo-100">Senha</label>
                        <input id="profilePassword" name="password" type="password" minlength="8" autocomplete="new-password" required class="w-full rounded-xl border border-indigo-700/60 bg-slate-950 px-4 py-3 text-white outline-none focus:border-cyan-400">
                        <p class="mt-1 text-xs text-indigo-300">Use pelo menos 8 caracteres.</p>
                    </div>
                    <button id="profileSubmit" type="submit" class="w-full rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 px-5 py-3 font-bold text-white transition hover:from-cyan-500 hover:to-blue-500 disabled:cursor-wait disabled:opacity-60">Criar perfil</button>
                </form>
                <button id="profileToggle" type="button" class="mt-3 w-full rounded-xl border border-indigo-700/60 px-5 py-3 text-sm font-semibold text-indigo-200 transition hover:bg-indigo-950">Já tenho um perfil</button>
                <p id="profileMessage" class="mt-4 min-h-5 text-sm text-indigo-300" role="status" aria-live="polite"></p>
                <p class="mt-4 border-t border-indigo-800/50 pt-4 text-xs leading-relaxed text-indigo-400">Os perfis e o progresso ficam somente neste navegador. Não use uma senha importante: os dados não são sincronizados nem recuperáveis em outro dispositivo.</p>
                <footer class="mt-4 border-t border-indigo-800/40 pt-3 text-center text-[11px] text-indigo-400/80">Sistema de perfil adicionado na atualização v2 do projeto.</footer>
            </div>
        `;
        gate.querySelector("#profileForm").addEventListener("submit", submitProfile);
        gate.querySelector("#profileToggle").addEventListener("click", () => showAccountMode(!createAccount));
        blockedContent = Array.from(document.body.children);
        blockedContent.forEach(element => { element.inert = true; });
        document.body.appendChild(gate);

        const badge = document.createElement("div");
        badge.id = "profileBadge";
        badge.className = "fixed bottom-5 left-4 z-40 hidden flex items-center gap-2 rounded-full border border-indigo-700/50 bg-slate-950/95 px-3 py-2 text-xs text-indigo-100 shadow-xl";
        badge.innerHTML = '<i class="fa-solid fa-user text-cyan-300" aria-hidden="true"></i><span id="profileBadgeName" class="max-w-28 truncate font-semibold"></span><button id="profileLogout" type="button" class="rounded-full px-2 py-1 text-indigo-300 transition hover:bg-rose-950 hover:text-rose-200">Sair</button>';
        badge.querySelector("#profileLogout").addEventListener("click", logout);
        document.body.appendChild(badge);

        try {
            const activeId = sessionStorage.getItem(activeProfileKey);
            if (activeId) {
                const profiles = readProfiles();
                const account = Object.keys(profiles).map(key => profiles[key]).find(profile => profile.id === activeId);
                if (account) {
                    authenticate(account);
                    return;
                }
                sessionStorage.removeItem(activeProfileKey);
            }
        } catch (error) {
            console.error("Não foi possível recuperar a sessão do perfil:", error);
            setMessage("Não foi possível recuperar a sessão salva. Entre novamente.", true);
        }

        try {
            createAccount = Object.keys(readProfiles()).length === 0;
        } catch (error) {
            console.error("Não foi possível carregar os perfis deste dispositivo:", error);
        }
        showAccountMode(createAccount);
        document.getElementById("profileNickname").focus();
    }

    window.GameProfile = {
        get current() {
            return currentProfile;
        },
        verifyCredentials,
        isAuthenticated(profileId) {
            return verifiedProfiles.has(profileId);
        }
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", mount, { once: true });
    } else {
        mount();
    }
})();
