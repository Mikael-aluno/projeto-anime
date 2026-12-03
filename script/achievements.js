(() => {
    const storageKey = "otakuExpertAchievements";
    const migrationKey = "otakuExpertAchievementsMigrated";
    const modeNames = {
        eyes: "Olhos",
        image: "Imagem",
        frame: "Frame",
        voice: "Voz"
    };
    const validModes = Object.keys(modeNames);
    const modeProgress = field => mode => `${stats[field][mode]}/10 em ${modeNames[mode]}`;
    const achievements = [
        { id: "primeiro_acerto", name: "Primeiro olhar", description: "Acerte seu primeiro desafio em qualquer modo.", icon: "fa-eye" },
        { id: "dez_acertos", name: "Olho treinado", description: "Acerte 10 desafios somando todos os modos.", icon: "fa-bullseye" },
        { id: "streak_tres", name: "No ritmo", description: "Consiga uma sequência de 3 acertos em qualquer modo.", icon: "fa-fire" },
        { id: "streak_cinco", name: "Olhar mortal", description: "Consiga uma sequência de 5 acertos em qualquer modo.", icon: "fa-bolt" },
        { id: "streak_dez", name: "Lenda dos animes", description: "Consiga uma sequência de 10 acertos em qualquer modo.", icon: "fa-dragon", progress: () => `${Math.min(stats.bestStreak, 10)}/10` },
        { id: "mil_pontos", name: "Mestre dos pontos", description: "Alcance 1.000 pontos em uma partida.", icon: "fa-coins" },
        { id: "mil_pontos_todos", name: "Dominador dos modos", description: "Faça pelo menos 1.000 pontos em cada modo.", icon: "fa-star", progress: () => `${validModes.filter(mode => stats.bestScores[mode] >= 1000).length}/4 modos` },
        { id: "jogo_perfeito", name: "Perfeição absoluta", description: "Conclua uma partida sem errar nenhum palpite.", icon: "fa-crown" },
        { id: "primeiro_modo", name: "Desafio concluído", description: "Complete uma partida em qualquer modo.", icon: "fa-flag-checkered" },
        { id: "todos_os_modos", name: "Otaku completo", description: "Complete uma partida em cada um dos 4 modos.", icon: "fa-trophy", progress: () => `${stats.completedModes.length}/4 modos` },
        { id: "acertou_todos_os_modos", name: "Versátil", description: "Acerte ao menos um desafio em cada modo.", icon: "fa-shuffle", progress: () => `${validModes.filter(mode => stats.correctByMode[mode] > 0).length}/4 modos` },
        { id: "vinte_cinco_acertos", name: "Caçador de personagens", description: "Acerte 25 desafios somando todos os modos.", icon: "fa-crosshairs", progress: () => `${Math.min(stats.totalCorrect, 25)}/25` },
        { id: "cinquenta_acertos", name: "Enciclopédia otaku", description: "Acerte 50 desafios somando todos os modos.", icon: "fa-book-open", progress: () => `${Math.min(stats.totalCorrect, 50)}/50` },
        { id: "cem_acertos", name: "Lenda otaku", description: "Acerte 100 desafios somando todos os modos.", icon: "fa-gem", progress: () => `${Math.min(stats.totalCorrect, 100)}/100` },
        { id: "dez_partidas", name: "Maratonista", description: "Conclua 10 partidas em qualquer combinação de modos.", icon: "fa-person-running", progress: () => `${Math.min(totalCompleted(), 10)}/10` },
        { id: "vinte_cinco_partidas", name: "Apaixonado por quizzes", description: "Conclua 25 partidas somando todos os modos.", icon: "fa-heart", progress: () => `${Math.min(totalCompleted(), 25)}/25` },
        { id: "primeira_tentativa", name: "Instinto perfeito", description: "Acerte um desafio sem errar nenhuma vez.", icon: "fa-wand-magic-sparkles" },
        { id: "torneio", name: "Espírito competitivo", description: "Acerte um desafio no modo Torneio de Imagem.", icon: "fa-ranking-star" },
        { id: "torneio_cinco", name: "Campeão do torneio", description: "Acerte 5 desafios no modo Torneio de Imagem.", icon: "fa-medal", progress: () => `${Math.min(stats.tournamentCorrect, 5)}/5` },
        ...validModes.map(mode => ({
            id: `especialista_${mode}`,
            name: `Especialista: ${modeNames[mode]}`,
            description: `Acerte 10 desafios no modo ${modeNames[mode]}.`,
            icon: "fa-award",
            progress: () => modeProgress("correctByMode")(mode)
        })),
        ...validModes.map(mode => ({
            id: `veterano_${mode}`,
            name: `Veterano: ${modeNames[mode]}`,
            description: `Conclua 5 partidas no modo ${modeNames[mode]}.`,
            icon: "fa-shield-halved",
            progress: () => `${Math.min(stats.completedByMode[mode], 5)}/5 partidas`
        }))
    ];
    const achievementIds = achievements.map(achievement => achievement.id);
    let toastQueue = [];
    let toastTimer = null;
    let toastActive = false;

    function emptyStats() {
        return {
            unlocked: [],
            totalCorrect: 0,
            completedModes: [],
            correctByMode: {},
            completedByMode: {},
            bestScores: {},
            bestStreak: 0,
            tournamentCorrect: 0
        };
    }

    function totalCompleted() {
        return validModes.reduce((total, mode) => total + stats.completedByMode[mode], 0);
    }

    function updateHighScore(mode, score) {
        if (Number.isFinite(score) && score > stats.bestScores[mode]) {
            stats.bestScores[mode] = score;
        }
        if (score >= 1000) unlock("mil_pontos");
        if (validModes.every(completedMode => stats.bestScores[completedMode] >= 1000)) {
            unlock("mil_pontos_todos");
        }
    }

    function loadStats(profileId) {
        if (!profileId) return emptyStats();

        try {
            const scoped = JSON.parse(localStorage.getItem(`${storageKey}:${profileId}`) || "null");
            const saved = scoped && typeof scoped === "object" ? scoped : emptyStats();
            const shouldMigrate = localStorage.getItem(migrationKey) !== "true";
            const legacy = shouldMigrate
                ? JSON.parse(localStorage.getItem(storageKey) || "null")
                : null;
            const legacyEyes = shouldMigrate
                ? JSON.parse(localStorage.getItem("eyesAchievementStats") || "null")
                : null;
            const legacyIds = {
                primeiro_acerto: "primeiro_acerto",
                dez_acertos: "dez_acertos",
                streak_tres: "streak_tres",
                streak_cinco: "streak_cinco",
                mil_pontos: "mil_pontos",
                jogo_perfeito: "jogo_perfeito"
            };
            const oldUnlocked = [
                ...(legacy && Array.isArray(legacy.unlocked) ? legacy.unlocked : []),
                ...(legacyEyes && Array.isArray(legacyEyes.unlocked)
                    ? legacyEyes.unlocked.map(id => legacyIds[id]).filter(Boolean)
                    : [])
            ];
            const mergeCounts = field => validModes.reduce((counts, mode) => {
                const values = [saved, legacy].filter(value => value && value[field]);
                counts[mode] = values.reduce((highest, value) => {
                    const count = value[field][mode];
                    return Number.isSafeInteger(count) && count >= 0 ? Math.max(highest, count) : highest;
                }, 0);
                return counts;
            }, {});
            const oldModes = legacy && Array.isArray(legacy.completedModes) ? legacy.completedModes : [];

            return {
                unlocked: [...new Set([
                    ...(Array.isArray(saved.unlocked) ? saved.unlocked.filter(id => achievementIds.includes(id)) : []),
                    ...oldUnlocked.filter(id => achievementIds.includes(id))
                ])],
                totalCorrect: Math.max(0, saved.totalCorrect || 0, legacy && legacy.totalCorrect || 0, legacyEyes && legacyEyes.totalCorrect || 0),
                completedModes: [...new Set([
                    ...(Array.isArray(saved.completedModes) ? saved.completedModes : []),
                    ...oldModes
                ].filter(mode => validModes.includes(mode)))],
                correctByMode: mergeCounts("correctByMode"),
                completedByMode: mergeCounts("completedByMode"),
                bestScores: mergeCounts("bestScores"),
                bestStreak: Math.max(saved.bestStreak || 0, legacy && legacy.bestStreak || 0),
                tournamentCorrect: Math.max(saved.tournamentCorrect || 0, legacy && legacy.tournamentCorrect || 0)
            };
        } catch (error) {
            console.warn("Não foi possível carregar as conquistas deste perfil:", error);
            return emptyStats();
        }
    }

    let activeProfileId = window.GameProfile && window.GameProfile.current
        ? window.GameProfile.current.id
        : null;
    let stats = loadStats(activeProfileId);

    function saveStats() {
        if (!activeProfileId) return;

        try {
            localStorage.setItem(`${storageKey}:${activeProfileId}`, JSON.stringify(stats));
            if (localStorage.getItem(migrationKey) !== "true") {
                localStorage.setItem(migrationKey, "true");
            }
        } catch (error) {
            console.warn("Não foi possível salvar as conquistas deste perfil:", error);
        }
    }

    document.addEventListener("gameprofile:authenticated", event => {
        activeProfileId = event.detail.id;
        stats = loadStats(activeProfileId);
        toastQueue = [];
        toastActive = false;
        saveStats();
        render();
    });

    if (activeProfileId) saveStats();

    function showNextToast() {
        const toast = document.getElementById("achievementToast");
        if (!toast || toastQueue.length === 0) {
            toastActive = false;
            return;
        }

        const achievement = toastQueue.shift();
        toastActive = true;
        document.getElementById("achievementToastIcon").className = `fa-solid ${achievement.icon}`;
        document.getElementById("achievementToastName").textContent = achievement.name;
        toast.classList.remove("hidden");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toast.classList.add("hidden");
            toastActive = false;
            showNextToast();
        }, 3200);
    }

    function unlock(id) {
        if (!achievementIds.includes(id) || stats.unlocked.includes(id)) return;

        stats.unlocked.push(id);
        const achievement = achievements.find(item => item.id === id);
        toastQueue.push(achievement);
        saveStats();
        render();
        if (!toastActive) showNextToast();
    }

    function render() {
        const list = document.getElementById("achievementsList");
        const count = document.getElementById("achievementCount");
        if (!list || !count) return;

        list.replaceChildren();
        achievements.forEach(achievement => {
            const isUnlocked = stats.unlocked.includes(achievement.id);
            const card = document.createElement("div");
            card.className = isUnlocked
                ? "rounded-xl border border-yellow-500/40 bg-yellow-400/10 p-4"
                : "rounded-xl border border-slate-700/70 bg-slate-950/50 p-4 opacity-60";

            const row = document.createElement("div");
            row.className = "flex items-center gap-3";
            const iconWrap = document.createElement("div");
            iconWrap.className = `flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl ${isUnlocked ? "bg-yellow-400 text-slate-950" : "bg-slate-800 text-slate-500"}`;
            const icon = document.createElement("i");
            icon.className = `fa-solid ${achievement.icon}`;
            icon.setAttribute("aria-hidden", "true");
            iconWrap.appendChild(icon);

            const copy = document.createElement("div");
            copy.className = "min-w-0";
            const name = document.createElement("p");
            name.className = `font-bold ${isUnlocked ? "text-yellow-300" : "text-slate-300"}`;
            name.textContent = achievement.name;
            const description = document.createElement("p");
            description.className = "mt-1 text-xs leading-relaxed text-indigo-200";
            description.textContent = achievement.description;
            copy.append(name, description);
            if (!isUnlocked && achievement.progress) {
                const progress = document.createElement("p");
                progress.className = "mt-2 text-[11px] font-semibold text-cyan-300";
                progress.textContent = achievement.progress();
                copy.appendChild(progress);
            }
            row.append(iconWrap, copy);

            if (isUnlocked) {
                const check = document.createElement("i");
                check.className = "fa-solid fa-check ml-auto text-emerald-400";
                check.setAttribute("aria-hidden", "true");
                row.appendChild(check);
            }

            card.appendChild(row);
            list.appendChild(card);
        });

        count.textContent = `${stats.unlocked.length}/${achievements.length}`;
    }

    function recordCorrect(mode, streak, score, isTournament, firstTry) {
        if (!activeProfileId || !validModes.includes(mode)) return;

        stats.totalCorrect++;
        stats.correctByMode[mode]++;
        stats.bestStreak = Math.max(stats.bestStreak, streak);
        if (isTournament) stats.tournamentCorrect++;
        saveStats();
        updateHighScore(mode, score);
        unlock("primeiro_acerto");
        if (stats.totalCorrect >= 10) unlock("dez_acertos");
        if (stats.totalCorrect >= 25) unlock("vinte_cinco_acertos");
        if (stats.totalCorrect >= 50) unlock("cinquenta_acertos");
        if (stats.totalCorrect >= 100) unlock("cem_acertos");
        if (streak >= 3) unlock("streak_tres");
        if (streak >= 5) unlock("streak_cinco");
        if (streak >= 10) unlock("streak_dez");
        if (firstTry) unlock("primeira_tentativa");
        if (stats.correctByMode[mode] >= 10) unlock(`especialista_${mode}`);
        if (validModes.every(correctMode => stats.correctByMode[correctMode] > 0)) {
            unlock("acertou_todos_os_modos");
        }
        if (isTournament) unlock("torneio");
        if (stats.tournamentCorrect >= 5) unlock("torneio_cinco");
    }

    function recordCompleted(mode, score, noMistakes) {
        if (!activeProfileId || !validModes.includes(mode)) return;

        if (!stats.completedModes.includes(mode)) {
            stats.completedModes.push(mode);
        }
        stats.completedByMode[mode]++;
        saveStats();
        updateHighScore(mode, score);
        unlock("primeiro_modo");
        if (noMistakes) unlock("jogo_perfeito");
        if (totalCompleted() >= 10) unlock("dez_partidas");
        if (totalCompleted() >= 25) unlock("vinte_cinco_partidas");
        if (stats.completedByMode[mode] >= 5) unlock(`veterano_${mode}`);
        if (validModes.every(completedMode => stats.completedModes.includes(completedMode))) {
            unlock("todos_os_modos");
        }
    }

    function runForProfile(profileId, callback) {
        if (!window.GameProfile || !window.GameProfile.isAuthenticated(profileId)) return;

        const previousProfileId = activeProfileId;
        const previousStats = stats;
        if (profileId !== activeProfileId) {
            activeProfileId = profileId;
            stats = loadStats(profileId);
        }

        try {
            callback();
            saveStats();
        } finally {
            activeProfileId = previousProfileId;
            stats = previousStats;
            render();
        }
    }

    function recordCorrectForProfile(profileId, mode, streak, score, isTournament, firstTry) {
        runForProfile(profileId, () => recordCorrect(mode, streak, score, isTournament, firstTry));
    }

    function recordCompletedForProfile(profileId, mode, score, noMistakes) {
        runForProfile(profileId, () => recordCompleted(mode, score, noMistakes));
    }

    function closeModal() {
        const modal = document.getElementById("eyesAchievementsModal");
        modal.classList.add("hidden");
        modal.classList.remove("flex");
    }

    function mount() {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "fixed bottom-5 right-4 z-40 flex items-center gap-1.5 rounded-full border border-yellow-400/50 bg-slate-950/95 px-2.5 py-2 text-xs font-bold text-white shadow-xl transition hover:bg-indigo-950 focus:outline-none focus:ring-2 focus:ring-yellow-400";
        button.setAttribute("aria-label", "Abrir conquistas");
        button.innerHTML = '<i class="fa-solid fa-medal text-yellow-400" aria-hidden="true"></i><span>Conquistas</span><span id="achievementCount" class="rounded-full bg-yellow-400 px-1 py-0.5 text-[9px] font-black text-slate-950"></span>';
        button.addEventListener("click", () => {
            render();
            const modal = document.getElementById("eyesAchievementsModal");
            modal.classList.remove("hidden");
            modal.classList.add("flex");
        });
        document.body.appendChild(button);

        const modal = document.createElement("div");
        modal.id = "eyesAchievementsModal";
        modal.className = "fixed inset-0 z-50 hidden items-start justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-md sm:items-center sm:p-4";
        modal.innerHTML = `
            <section class="my-auto relative w-full max-w-2xl rounded-3xl border border-yellow-600/40 bg-slate-900 p-4 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-labelledby="achievementsTitle">
                <button type="button" id="closeAchievementsButton" class="absolute right-4 top-4 text-indigo-400 transition hover:text-white" aria-label="Fechar conquistas">
                    <i class="fa-solid fa-xmark text-lg" aria-hidden="true"></i>
                </button>
                <div class="mb-5 pr-8">
                    <p class="text-xs font-bold uppercase tracking-[0.3em] text-yellow-400">Hall de fama</p>
                    <h2 id="achievementsTitle" class="mt-1 font-arcade text-xl font-black text-white">Conquistas</h2>
                    <p class="mt-2 text-xs text-indigo-300">Progresso deste perfil nos modos Olhos, Imagem, Frame e Voz.</p>
                </div>
                <div id="achievementsList" class="grid grid-cols-1 gap-3 sm:grid-cols-2"></div>
            </section>
        `;
        modal.addEventListener("click", event => {
            if (event.target === modal) closeModal();
        });
        modal.querySelector("#closeAchievementsButton").addEventListener("click", closeModal);
        document.body.appendChild(modal);

        const toast = document.createElement("div");
        toast.id = "achievementToast";
        toast.className = "fixed bottom-20 left-1/2 z-[60] hidden w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-2xl border border-yellow-400/50 bg-slate-950/95 p-4 shadow-2xl";
        toast.setAttribute("role", "status");
        toast.setAttribute("aria-live", "polite");
        toast.innerHTML = '<div class="flex items-center gap-3"><div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-yellow-400/15 text-2xl text-yellow-300"><i id="achievementToastIcon" class="fa-solid fa-medal" aria-hidden="true"></i></div><div class="min-w-0"><p class="text-xs font-bold uppercase tracking-wider text-yellow-400">Conquista desbloqueada!</p><p id="achievementToastName" class="mt-0.5 font-bold text-white"></p></div></div>';
        document.body.appendChild(toast);
        render();

        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && !modal.classList.contains("hidden")) closeModal();
        });
    }

    window.GameAchievements = {
        recordCorrect,
        recordCompleted,
        recordCorrectForProfile,
        recordCompletedForProfile
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", mount, { once: true });
    } else {
        mount();
    }
})();
