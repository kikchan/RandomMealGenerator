class MealGenerator {
    constructor() {
        this.apiUrl = 'https://www.themealdb.com/api/json/v1/1/random.php';
    this.lang = localStorage.getItem('app_lang') || 'en';
    this.translations = this.buildTranslations();
    this.historyKey = 'meal_history_v1';
    this.history = this.loadHistory();
    this.translationCache = new Map();
    this.currentMeal = null;
    this.historyPage = 1;
    this.historyPerPage = 10;
        this.init();
    }

    init() {
        const generateBtn = document.getElementById('generateBtn');
        generateBtn.addEventListener('click', () => this.generateRandomMeal());

        this.initLanguageSwitcher();
        this.applyTranslations();
        this.renderHistory();

        const clearBtn = document.getElementById('clearHistoryBtn');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => this.clearHistory());
        }
        
        // Generate a meal on page load
        this.generateRandomMeal();
    }

    async generateRandomMeal() {
        try {
            this.showLoading();
            this.hideError();
            this.hideMeal();

            const response = await fetch(this.apiUrl);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const data = await response.json();
            
            if (data.meals && data.meals.length > 0) {
                this.displayMeal(data.meals[0], true);
            } else {
                throw new Error('No meal data received');
            }
        } catch (error) {
            console.error('Error fetching meal:', error);
            this.showError();
        } finally {
            this.hideLoading();
        }
    }

    displayMeal(meal, pushToHistory = false) {
        // Set basic meal information
        this.currentMeal = meal;
        document.getElementById('mealName').textContent = meal.strMeal;
        document.getElementById('mealImage').src = meal.strMealThumb;
        document.getElementById('mealImage').alt = meal.strMeal;
        document.getElementById('mealCategory').textContent = meal.strCategory;
        document.getElementById('mealArea').textContent = meal.strArea;

        // Set fixed background image with gradient overlay for readability
        const bgUrl = (meal.strMealThumb||'').trim();
        if(bgUrl){
            document.body.style.background = `linear-gradient(135deg, rgba(102,126,234,0.82) 0%, rgba(118,75,162,0.82) 100%), url(${bgUrl}) center / cover fixed no-repeat`;
            document.body.style.backgroundAttachment='fixed';
        }

        // Set ingredients
        this.displayIngredients(meal);

        // Set instructions
        this.displayInstructions(meal.strInstructions);

        // Show original only; translation only on demand
        const controls = document.getElementById('translationControls');
        if (controls) {
            if (this.lang === 'en') {
                controls.classList.add('hidden');
            } else {
                controls.classList.remove('hidden');
                const btn = document.getElementById('toggleOriginalBtn');
                if (btn) {
                    btn.dataset.state = 'original';
                    btn.textContent = this.t('show_translated');
                    btn.onclick = () => this.toggleOriginalTranslation();
                }
            }
        }

        // Set video if available
        this.displayVideo(meal.strYoutube);

        // Show the meal container
        this.showMeal();

        if (pushToHistory) {
            this.addToHistory(meal);
        }
    }

    displayIngredients(meal) {
        const ingredientsList = document.getElementById('ingredientsList');
        ingredientsList.innerHTML = '';

        // The API provides ingredients and measures in separate fields (strIngredient1-20, strMeasure1-20)
        for (let i = 1; i <= 20; i++) {
            const ingredient = meal[`strIngredient${i}`];
            const measure = meal[`strMeasure${i}`];

            if (ingredient && ingredient.trim() !== '') {
                const ingredientDiv = document.createElement('div');
                ingredientDiv.className = 'ingredient-item';
                const measureText = measure && measure.trim() !== '' ? `${measure} ` : '';
                const fullOriginal = `${measureText}${ingredient}`;
                ingredientDiv.innerHTML = `
                    <i class="fas fa-check-circle" style="color: #27ae60; margin-right: 8px;"></i>
                    ${fullOriginal}
                `;
                ingredientDiv.setAttribute('data-original-full', fullOriginal);
                ingredientDiv.setAttribute('data-original-name', ingredient);
                ingredientsList.appendChild(ingredientDiv);
            }
        }
    }

    displayInstructions(instructions) {
        const instructionsDiv = document.getElementById('mealInstructions');
        const steps = instructions.split(/\r\n|\n|\r/).filter(step => step.trim() !== '');
        if (steps.length > 1) {
            instructionsDiv.innerHTML = steps.map(s=>s.trim()).join('<br><br>');
        } else {
            instructionsDiv.innerHTML = instructions;
        }
    }

    // -------------- Lazy translation (only on toggle) --------------
    async translateDynamicFieldsLazy() {
        if (this.lang === 'en' || !this.currentMeal) return;
        const meal = this.currentMeal;
        const mealNameEl = document.getElementById('mealName');
        if (!mealNameEl) return;
        this.clearTranslationBadges();
        const badge = document.createElement('span');
        badge.className = 'translating-badge';
        badge.textContent = this.t('translating') || 'Translating';
        mealNameEl.appendChild(badge);
        try {
            const target = this.lang;
            const ingredientEntries = [];
            for (let i = 1; i <= 20; i++) {
                const ing = meal[`strIngredient${i}`];
                if (ing && ing.trim() !== '') ingredientEntries.push(ing.trim());
            }
            const instructionsText = meal.strInstructions || '';
            const translatedIngredients = await this.translateArray(ingredientEntries, target);
            const translatedInstructions = await this.translateLongText(instructionsText, target);
            const ingredientsList = document.getElementById('ingredientsList');
            if (ingredientsList) {
                [...ingredientsList.querySelectorAll('.ingredient-item')].forEach((el, idx) => {
                    const originalName = ingredientEntries[idx];
                    if (!originalName) return;
                    const originalFull = el.getAttribute('data-original-full') || el.textContent.trim();
                    el.setAttribute('data-original-full', originalFull);
                    el.setAttribute('data-original-name', originalName);
                    const translatedName = translatedIngredients[idx] || originalName;
                    el.setAttribute('data-translated', translatedName);
                    const measurePart = (()=>{ const lf=originalFull.toLowerCase(); const ln=originalName.toLowerCase(); const pos=lf.lastIndexOf(ln); if(pos>0) return originalFull.slice(0,pos); return ''; })();
                    if (document.getElementById('toggleOriginalBtn')?.dataset.state === 'translated') {
                        el.innerHTML = `<i class=\"fas fa-check-circle\" style=\"color:#27ae60; margin-right:8px;\"></i>${measurePart}${translatedName}`;
                    }
                });
            }
            const instructionsDiv = document.getElementById('mealInstructions');
            if (instructionsDiv) {
                instructionsDiv.setAttribute('data-original', instructionsText);
                instructionsDiv.setAttribute('data-translated', translatedInstructions);
                if (document.getElementById('toggleOriginalBtn')?.dataset.state === 'translated') {
                    instructionsDiv.innerHTML = this.formatTranslatedInstructions(translatedInstructions);
                }
            }
        } catch (e) {
            console.warn('Lazy translation failed', e);
        } finally {
            this.clearTranslationBadges();
        }
    }

    clearTranslationBadges(){
        document.querySelectorAll('.translating-badge').forEach(b=>b.remove());
    }

    async translateText(text, target){
        if (!text || target === 'en') return text;
        if(!this.translationCache) this.translationCache=new Map();
        const key = `${target}::${text}`;
        if (this.translationCache.has(key)) return this.translationCache.get(key);
        try {
            let translated=text;
            if(location.hostname==='localhost'){
                // Use backend proxy if available
                const resp = await fetch('/api/translate', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ q:text, source:'en', target, format:'text' })});
                if(resp.ok){ const data=await resp.json(); translated = data.translated_text || data.translatedText || translated; }
            } else {
                // Direct MyMemory only (avoid LibreTranslate CORS noise)
                const MAX=450; // stay below 500 including URL encoding overhead
                const chunks=[]; if(text.length>MAX){ let start=0; while(start<text.length){ chunks.push(text.slice(start,start+MAX)); start+=MAX; } } else { chunks.push(text); }
                const outParts=[];
                for(const part of chunks){
                    const url='https://api.mymemory.translated.net/get?q='+encodeURIComponent(part)+'&langpair=en|'+encodeURIComponent(target);
                    try{ const r=await fetch(url); if(r.ok){ const j=await r.json(); const maybe=j?.responseData?.translatedText; outParts.push(maybe||part); } else { outParts.push(part); } }
                    catch{ outParts.push(part); }
                    // polite pacing to avoid rate limits
                    await new Promise(res=>setTimeout(res,110));
                }
                translated=outParts.join('\n');
            }
            this.translationCache.set(key, translated);
            return translated;
        } catch (e) { console.warn('Translation API error', e); return text; }
    }

    async translateArray(arr, target){
        if (target === 'en') return arr;
        if (!arr.length) return arr;
        const MAX=500; const results=[]; let bucket=[]; let bucketLen=0;
        const flush=async()=>{ if(!bucket.length) return; const joined=bucket.join('\n'); const translated=await this.translateText(joined,target); const parts=translated.split(/\n/); for(let i=0;i<bucket.length;i++){ results.push(parts[i]||bucket[i]); } bucket=[]; bucketLen=0; };
        for(const item of arr){ const addLen=item.length + (bucket.length?1:0); if(bucketLen+addLen>MAX){ await flush(); } bucket.push(item); bucketLen+=addLen; }
        await flush();
        return results;
    }
    async translateLongText(text,target){
        if(target==='en' || !text) return text;
        const MAX=500; const paragraphs=text.split(/\r?\n+/).filter(p=>p.trim()!=='');
        const chunks=[]; let current=''; const pushCurrent=()=>{ if(current){ chunks.push(current); current=''; } };
        for(const para of paragraphs){
            const sentences=para.split(/(?<=[.!?])\s+/);
            for(const s of sentences){
                if((current.length + s.length + 1) > MAX){ pushCurrent(); }
                if(s.length>MAX){ let start=0; while(start < s.length){ const slice=s.slice(start, start+MAX-10); chunks.push(slice); start += (MAX-10); } }
                else { current += (current? ' ' : '') + s; }
            }
            pushCurrent();
        }
        pushCurrent();
        const translatedParts=[]; for(const ch of chunks){ translatedParts.push(await this.translateText(ch,target)); }
        return translatedParts.join('\n');
    }

    enableToggleControls() { /* unused in lazy version */ }

    async toggleOriginalTranslation() {
        const btn = document.getElementById('toggleOriginalBtn');
        if (!btn) return;
        const state = btn.dataset.state || 'original';
        if (state === 'original') {
            await this.translateDynamicFieldsLazy();
            // show translated
            document.querySelectorAll('.ingredient-item').forEach(el => {
                const trans = el.getAttribute('data-translated');
                const originalFull = el.getAttribute('data-original-full') || el.textContent.trim();
                const originalName = el.getAttribute('data-original-name') || originalFull;
                const measurePart = (()=>{ const lf=originalFull.toLowerCase(); const ln=originalName.toLowerCase(); const pos=lf.lastIndexOf(ln); if(pos>0) return originalFull.slice(0,pos); return ''; })();
                if (trans) {
                    el.innerHTML = `<i class=\"fas fa-check-circle\" style=\"color:#27ae60; margin-right:8px;\"></i>${measurePart}${trans}`;
                } else {
                    el.setAttribute('data-original-full', originalFull);
                }
            });
            const instructionsDiv = document.getElementById('mealInstructions');
            if (instructionsDiv) {
                const t = instructionsDiv.getAttribute('data-translated');
                const o = instructionsDiv.getAttribute('data-original');
                if (t) instructionsDiv.innerHTML = this.formatTranslatedInstructions(t);
                else instructionsDiv.setAttribute('data-original', instructionsDiv.innerText);
            }
            btn.dataset.state = 'translated';
            btn.textContent = this.t('show_original');
        } else {
            // revert to original
            document.querySelectorAll('.ingredient-item').forEach(el => {
                const origFull = el.getAttribute('data-original-full');
                if (origFull) {
                    el.innerHTML = `<i class=\"fas fa-check-circle\" style=\"color:#27ae60; margin-right:8px;\"></i>${origFull}`;
                }
            });
            const instructionsDiv = document.getElementById('mealInstructions');
            if (instructionsDiv) {
                const o = instructionsDiv.getAttribute('data-original');
                if (o) instructionsDiv.innerHTML = this.formatOriginalInstructions(o);
            }
            btn.dataset.state = 'original';
            btn.textContent = this.t('show_translated');
        }
    }

    formatTranslatedInstructions(text){
        return text.split(/\n+/).map(l=>l.trim()).filter(Boolean).join('<br><br>');
    }
    formatOriginalInstructions(text){
        const steps = text.split(/\r?\n/).filter(s=>s.trim()!=='');
        if (steps.length > 1) return steps.map(s=>s.trim()).join('<br><br>');
        return text;
    }

    displayVideo(youtubeUrl) {
        const videoSection = document.getElementById('videoSection');
        const videoIframe = document.getElementById('mealVideo');

        if (youtubeUrl && youtubeUrl.trim() !== '') {
            // Convert YouTube URL to embed format
            const videoId = this.extractYouTubeVideoId(youtubeUrl);
            
            if (videoId) {
                const embedUrl = `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`;
                videoIframe.src = embedUrl;
                videoSection.classList.remove('hidden');
            } else {
                videoSection.classList.add('hidden');
            }
        } else {
            videoSection.classList.add('hidden');
        }
    }

    extractYouTubeVideoId(url) {
        const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
        const match = url.match(regExp);
        return (match && match[2].length === 11) ? match[2] : null;
    }

    // ---------- History -----------
    loadHistory() {
        try {
            const raw = localStorage.getItem(this.historyKey);
            if (!raw) return [];
            return JSON.parse(raw) || [];
        } catch {
            return [];
        }
    }

    saveHistory() {
        localStorage.setItem(this.historyKey, JSON.stringify(this.history.slice(0, 50)));
    }

    addToHistory(meal) {
    const entry = { id: meal.idMeal, name: meal.strMeal, thumb: meal.strMealThumb, area: meal.strArea, ts: Date.now(), meal };
        if (this.history[0] && this.history[0].id === entry.id) return;
        this.history.unshift(entry);
        this.saveHistory();
        this.renderHistory();
    }

    clearHistory() {
        if (!confirm(this.t('confirm_clear'))) return;
        this.history = [];
        this.saveHistory();
        this.renderHistory();
    }

    renderHistory() {
        const list = document.getElementById('historyList');
        const pag = document.getElementById('historyPagination');
        if (!list) return;
        list.innerHTML = '';
        if (this.history.length === 0) {
            if (pag) pag.classList.add('hidden');
            const empty = document.createElement('div');
            empty.className = 'history-empty';
            empty.textContent = this.t('history_empty');
            list.appendChild(empty);
            return;
        }
        const totalPages = Math.ceil(this.history.length / this.historyPerPage) || 1;
        if (this.historyPage > totalPages) this.historyPage = totalPages;
        const start = (this.historyPage - 1) * this.historyPerPage;
        const slice = this.history.slice(start, start + this.historyPerPage);
        slice.forEach(item => {
            const div = document.createElement('div');
            div.className = 'history-item';
            const date = new Date(item.ts);
            const time = date.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
                const flag = this.flagForArea(item.area);
                div.innerHTML = `<span class="flag">${flag}</span><strong>${item.name}</strong><span class="time">${time}</span>`;
            div.addEventListener('click', () => this.displayMeal(item.meal, false));
            list.appendChild(div);
        });
        if (pag) {
            pag.classList.remove('hidden');
            const prev = document.getElementById('historyPrev');
            const next = document.getElementById('historyNext');
            const info = document.getElementById('historyPageInfo');
            if (prev) { prev.disabled = this.historyPage === 1; prev.onclick = () => { if (this.historyPage > 1) { this.historyPage--; this.renderHistory(); } }; }
            if (next) { next.disabled = this.historyPage === totalPages; next.onclick = () => { if (this.historyPage < totalPages) { this.historyPage++; this.renderHistory(); } }; }
            if (info) info.textContent = `${this.historyPage} / ${totalPages}`;
        }
    }

    flagForArea(area){
        if(!area) return '🏳️';
        const map={ 'american':'🇺🇸','british':'🇬🇧','canadian':'🇨🇦','chinese':'🇨🇳','croatian':'🇭🇷','dutch':'🇳🇱','egyptian':'🇪🇬','french':'🇫🇷','greek':'🇬🇷','indian':'🇮🇳','irish':'🇮🇪','italian':'🇮🇹','jamaican':'🇯🇲','japanese':'🇯🇵','kenyan':'🇰🇪','malaysian':'🇲🇾','mexican':'🇲🇽','moroccan':'🇲🇦','polish':'🇵🇱','portuguese':'🇵🇹','russian':'🇷🇺','spanish':'🇪🇸','thai':'🇹🇭','tunisian':'🇹🇳','turkish':'🇹🇷','vietnamese':'🇻🇳'};
        const key=area.toLowerCase();
        return map[key]||'🍽️';
    }

    // ---------- i18n -----------
    buildTranslations() {
        return {
            en: {
                app_title: 'Random Meal Generator',
                tagline: 'Discover delicious recipes from around the world',
                generate_btn: 'Generate Random Meal',
                ingredients: 'Ingredients',
                instructions: 'Instructions',
                video_title: 'Watch Recipe Video',
                error_generic: 'Oops! Something went wrong. Please try again.',
                history_title: 'History',
                clear_history: 'Clear',
                history_empty: 'No recipes yet. Generate one!',
                confirm_clear: 'Clear history? This cannot be undone.',
                translating: 'Translating',
                original: 'Original',
                show_original: 'Show Original',
                show_translated: 'Show Translation'
            },
            es: {
                app_title: 'Generador de Comidas Aleatorias',
                tagline: 'Descubre deliciosas recetas de todo el mundo',
                generate_btn: 'Generar Comida Aleatoria',
                ingredients: 'Ingredientes',
                instructions: 'Instrucciones',
                video_title: 'Ver Video de la Receta',
                error_generic: '¡Ups! Algo salió mal. Inténtalo de nuevo.',
                history_title: 'Historial',
                clear_history: 'Borrar',
                history_empty: 'Sin recetas aún. ¡Genera una!',
                confirm_clear: '¿Borrar historial? Esta acción no se puede deshacer.',
                translating: 'Traduciendo',
                original: 'Original',
                show_original: 'Mostrar original',
                show_translated: 'Mostrar traducción'
            },
            bg: {
                app_title: 'Генератор на случайни ястия',
                tagline: 'Открийте вкусни рецепти от целия свят',
                generate_btn: 'Ново случайно ястие',
                ingredients: 'Съставки',
                instructions: 'Инструкции',
                video_title: 'Видео на рецептата',
                error_generic: 'Опа! Нещо се обърка. Опитайте отново.',
                history_title: 'История',
                clear_history: 'Изчисти',
                history_empty: 'Няма рецепти. Генерирайте!',
                confirm_clear: 'Да се изчисти ли историята? Действието е необратимо.',
                translating: 'Превеждане',
                original: 'Оригинал',
                show_original: 'Покажи оригинала',
                show_translated: 'Покажи превода'
            }
        };
    }

    t(key) { return (this.translations[this.lang] && this.translations[this.lang][key]) || this.translations.en[key] || key; }

    applyTranslations() {
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            el.innerHTML = this.t(key);
        });
        const generateBtn = document.getElementById('generateBtn');
        if (generateBtn) generateBtn.innerHTML = `<i class="fas fa-dice"></i> ${this.t('generate_btn')}`;
        const clearBtn = document.getElementById('clearHistoryBtn');
        if (clearBtn) clearBtn.textContent = this.t('clear_history');
        // Update empty state if present
        const list = document.getElementById('historyList');
        if (list && list.children.length === 1 && list.firstChild.classList.contains('history-empty')) {
            list.firstChild.textContent = this.t('history_empty');
        }
        // Update placeholder i18n attributes if needed
    }

    initLanguageSwitcher() {
        document.querySelectorAll('.lang-btn').forEach(btn => {
            const lang = btn.dataset.lang;
            if (lang === this.lang) btn.classList.add('active');
            btn.addEventListener('click', () => {
                this.lang = lang;
                localStorage.setItem('app_lang', lang);
                document.querySelectorAll('.lang-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.applyTranslations();
            });
        });
    }

    showLoading() {
        document.getElementById('loadingSpinner').classList.remove('hidden');
    }

    hideLoading() {
        document.getElementById('loadingSpinner').classList.add('hidden');
    }

    showMeal() {
        document.getElementById('mealContainer').classList.remove('hidden');
    }

    hideMeal() {
        document.getElementById('mealContainer').classList.add('hidden');
    }

    showError() {
        document.getElementById('errorMessage').classList.remove('hidden');
    }

    hideError() {
        document.getElementById('errorMessage').classList.add('hidden');
    }
}

// Initialize the meal generator when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new MealGenerator();
});

// Add some nice animations and interactions
document.addEventListener('DOMContentLoaded', () => {
    // Add hover effect to ingredient items
    document.addEventListener('mouseover', (e) => {
        if (e.target.classList.contains('ingredient-item')) {
            e.target.style.transform = 'translateX(5px)';
        }
    });

    document.addEventListener('mouseout', (e) => {
        if (e.target.classList.contains('ingredient-item')) {
            e.target.style.transform = 'translateX(0)';
        }
    });

    // Add smooth scrolling to meal content when generated
    const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            if (mutation.type === 'attributes' && 
                mutation.attributeName === 'class' && 
                mutation.target.id === 'mealContainer') {
                
                if (!mutation.target.classList.contains('hidden')) {
                    setTimeout(() => {
                        mutation.target.scrollIntoView({ 
                            behavior: 'smooth', 
                            block: 'start' 
                        });
                    }, 300);
                }
            }
        });
    });

    const mealContainer = document.getElementById('mealContainer');
    if (mealContainer) {
        observer.observe(mealContainer, { attributes: true });
    }
});
