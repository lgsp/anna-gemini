document.addEventListener('DOMContentLoaded', () => {

    // --- SETUP ---
    const app = {
        header: document.getElementById('app-header'),
        content: document.getElementById('activity-content'),
        correctionBox: document.getElementById('correction-box'),
        footer: document.getElementById('activity-footer'),
        dateDisplay: document.getElementById('date-display'),
        dateSubtitleDisplay: document.getElementById('date-subtitle-display'),
        timer: document.getElementById('activity-timer'),
        score: document.getElementById('activity-score'),
    };

    // --- INITIALISATION DU SDK TELEGRAM ---
    // Le client Telegram n'affichera le contenu 
    // que si cette méthode est appelée.
    Telegram.WebApp.ready();
    // Demande à la Mini App de s'agrandir à la 
    // taille maximale disponible.
    Telegram.WebApp.expand();



    // --- INTERNATIONALIZATION (i18n) & STRINGS ---
    // Gère toutes les chaînes de texte pour changer la langue facilement
    const strings = {
        score: { fr: 'Score', en: 'Score', ru: 'Счет' },
        time: { fr: 'Temps', en: 'Time', ru: 'Время' },
        submit: { fr: 'Valider', en: 'Submit', ru: 'Ок' },
        correct_answer_is: { fr: 'La bonne réponse est', en: 'The correct answer is', ru: 'Правильный ответ' },
        good_job: { fr: 'Bravo !', en: 'Good job!', ru: 'Молодец!' }
    };

    // --- STATE MANAGEMENT ---
    let state = {
        lang: 'fr', // La langue du jour (fr ou en)
        today: new Date(),
        currentActivityIndex: 0,
        score: 0,
        timerInterval: null,
        mathQuestions: []
    };
    
    // --- DATA (activités, etc.) ---
    const program = {
        // Dimanche = 0, Lundi = 1, ..., Samedi = 6
        1: [ // Lundi
            { type: 'math_quiz', count: 10, operator: '+', max_val: 9, title: { fr: 'Additions', ru: 'Сложение' } },
        ],
        2: [ // Mardi
            { type: 'math_quiz', count: 10, operator: '*', max_val: 10, title: { en: 'Multiplication', ru: 'Умножение' } }
        ],
        // ... Ajoutez les autres jours ici
    };
    
    // --- UTILITY FUNCTIONS ---
    // Fonction pour pauser l'exécution (utilisée avec async/await)
    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    // Détermine la langue du jour : un jour sur deux
    function getLangForDate(date) {
        const epoch = new Date('2024-01-01'); // Point de départ fixe
        const diff = date.getTime() - epoch.getTime();
        const daysSinceEpoch = Math.floor(diff / (1000 * 60 * 60 * 24));
        return (daysSinceEpoch % 2 === 0) ? 'fr' : 'en'; // Alterne entre français et anglais
    }

    // Traduit une clé de texte
    function t(key) { return strings[key][state.lang]; }
    // Donne le sous-titre russe
    function ts(key) { return strings[key]['ru']; }

    // --- INITIALIZATION ---
    function init() {
        // 1. Définir la date et la langue du jour
        state.lang = getLangForDate(state.today);
        
        // 2. Afficher la date formatée
        const dateOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        app.dateDisplay.textContent = state.today.toLocaleDateString(state.lang, dateOptions);
        app.dateSubtitleDisplay.textContent = state.today.toLocaleDateString('ru-RU', dateOptions);

        // 3. Charger les activités du jour
        const dayOfWeek = state.today.getDay(); // 0=dim, 1=lun, etc.
        const activities = program[dayOfWeek];

        if (activities) {
            runNextActivity(activities);
        } else {
            app.content.innerHTML = `<h2>Нет заданий на сегодня. Отдыхай!</h2>`; // Pas de tâches pour aujourd'hui. Repose-toi !
        }
    }

    // --- CORE LOGIC ---
    async function runNextActivity(activities) {
        if (state.timerInterval) clearInterval(state.timerInterval);
        app.correctionBox.classList.add('hidden');

        if (state.currentActivityIndex >= activities.length) {
            app.content.innerHTML = `<h2>${t('good_job')}</h2>`;
            return;
        }

        const activity = activities[state.currentActivityIndex];
        // Met à jour le titre dans la langue du jour avec sous-titre russe
        app.header.innerHTML += `<h2 id="activity-title">${activity.title[state.lang]} <span class="subtitle">(${activity.title.ru})</span></h2>`;
        
        switch (activity.type) {
            case 'math_quiz':
                await runMathQuiz(activity);
                break;
            // ... autres types d'activités
        }

        state.currentActivityIndex++;
        runNextActivity(activities);
    }
    
    // --- ACTIVITY MODULE: MATH QUIZ ---
    async function runMathQuiz(config) {
        // Initialisation du quiz
        state.score = 0;
        state.mathQuestions = [];
        for (let i = 0; i < config.count; i++) {
            let a = Math.floor(Math.random() * (config.max_val + 1));
            let b = Math.floor(Math.random() * (config.max_val + 1));
            if (config.operator === '-' && a < b) [a, b] = [b, a]; // Pas de négatifs pour la soustraction
            const question = `${a} ${config.operator} ${b}`;
            const answer = eval(question); // Attention: eval() est ok ici car nous contrôlons les entrées.
            state.mathQuestions.push({ question, answer });
        }
        
        app.score.textContent = `${t('score')} (${ts('score')}): ${state.score} / ${config.count}`;

        // Boucle sur les questions
        while (state.mathQuestions.length > 0) {
            const current = state.mathQuestions.shift();
            const userAnswer = await askMathQuestion(current);

            app.correctionBox.classList.remove('hidden');

            if (userAnswer === current.answer) {
                state.score++;
                app.score.textContent = `${t('score')} (${ts('score')}): ${state.score} / ${config.count}`;
                app.correctionBox.className = 'correct';
                app.correctionBox.innerHTML = `✅ ${t('good_job')}`;
            } else {
                state.mathQuestions.push(current); // On remet la question à la fin
                app.correctionBox.className = 'incorrect';
                app.correctionBox.innerHTML = `❌ ${t('correct_answer_is')} (${ts('correct_answer_is')}): <strong>${current.question} = ${current.answer}</strong>`;
            }
            await sleep(2500); // Laisse le temps de lire la correction
            app.correctionBox.classList.add('hidden');
        }
    }

    function askMathQuestion(q) {
        return new Promise(resolve => {
            app.content.innerHTML = `
                <div class="math-quiz-container">
                    <div class="math-question">${q.question}</div>
                    <form class="math-form">
                        <input type="number" class="math-input" autofocus />
                        <button type="submit" class="math-submit">${t('submit')} <br><span class="subtitle">${ts('submit')}</span></button>
                    </form>
                </div>
            `;
            const form = app.content.querySelector('.math-form');
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                const input = app.content.querySelector('.math-input');
                resolve(parseInt(input.value, 10));
            });
        });
    }

    // --- Démarrage de l'application ---
    init();

});