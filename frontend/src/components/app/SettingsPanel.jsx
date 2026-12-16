import { useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faXmark, faCircleCheck } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../../i18n.jsx';
import { api } from '../../api.js';
import { Button, ChoiceChips, Field, Notice, errorText, inputClass } from './ui.jsx';

const MAX_CHARACTERS = 50;

// Source names are edited as one comma-separated line (Arabic or Latin comma).
function toForm(project) {
  return {
    title: project.title,
    sourceLanguage: project.sourceLanguage,
    arabicStyle: project.arabicStyle,
    notes: project.notes ?? '',
    characters: project.characters.map((c, index) => ({
      key: `c${index}`,
      arabic: c.arabic,
      sourceNames: (c.sourceNames ?? []).join('، '),
      gender: c.gender,
      about: c.about ?? '',
    })),
  };
}

function toRequest(form) {
  return {
    title: form.title.trim(),
    sourceLanguage: form.sourceLanguage,
    arabicStyle: form.arabicStyle,
    notes: form.notes,
    characters: form.characters
      .filter((c) => c.arabic.trim())
      .map((c) => ({
        arabic: c.arabic.trim(),
        sourceNames: c.sourceNames.split(/[,،]/).map((n) => n.trim()).filter(Boolean).slice(0, 10),
        gender: c.gender,
        about: c.about.trim() || null,
      })),
  };
}

function CharacterRow({ character, onChange, onRemove }) {
  const { t } = useLanguage();
  const s = t.app.project;
  const set = (key) => (e) => onChange({ ...character, [key]: e.target.value });
  return (
    <li className="border-[3px] border-manga-ink bg-white p-3">
      <div className="flex items-start gap-2">
        <div className="flex-1 grid gap-3 min-w-0">
          <Field label={s.charArabic}>
            {(props) => <input {...props} value={character.arabic} onChange={set('arabic')} maxLength={60} required className={inputClass} />}
          </Field>
          <Field label={s.charSource} hint={s.charSourceHint}>
            {(props) => <input {...props} value={character.sourceNames} onChange={set('sourceNames')} dir="auto" className={inputClass} />}
          </Field>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label={s.removeCharacter}
          title={s.removeCharacter}
          className="w-8 h-8 shrink-0 flex items-center justify-center border-[3px] border-manga-ink text-manga-ink hover:bg-manga-red hover:text-white transition-colors"
        >
          <FontAwesomeIcon icon={faXmark} />
        </button>
      </div>
      <div className="mt-3">
        <ChoiceChips
          name={`gender-${character.key}`}
          label={s.charGender}
          value={character.gender}
          onChange={(gender) => onChange({ ...character, gender })}
          options={Object.entries(s.genders).map(([value, label]) => ({ value, label }))}
        />
      </div>
      <Field label={s.charAbout} className="mt-3">
        {(props) => (
          <input {...props} value={character.about} onChange={set('about')} maxLength={300} placeholder={s.charAboutHint} className={inputClass} />
        )}
      </Field>
    </li>
  );
}

export default function SettingsPanel({ project, onSaved }) {
  const { t } = useLanguage();
  const s = t.app.project;
  const [form, setForm] = useState(() => toForm(project));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [savedAt, setSavedAt] = useState(null);

  const baseline = useMemo(() => JSON.stringify(toRequest(toForm(project))), [project]);
  const dirty = JSON.stringify(toRequest(form)) !== baseline;

  useEffect(() => {
    if (dirty) setSavedAt(null);
  }, [dirty]);

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  function updateCharacter(index, next) {
    setForm((f) => ({ ...f, characters: f.characters.map((c, i) => (i === index ? next : c)) }));
  }

  function addCharacter() {
    setForm((f) => ({
      ...f,
      characters: [...f.characters, { key: `n${Date.now()}`, arabic: '', sourceNames: '', gender: 'unknown', about: '' }],
    }));
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const updated = await api.updateProject(project.id, toRequest(form));
      onSaved(updated);
      setForm(toForm(updated));
      setSavedAt(Date.now());
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="bg-white border-[4px] border-manga-ink" aria-labelledby="settings-title">
      <h2 id="settings-title" className="font-display text-3xl text-manga-ink px-5 pt-5">{s.settings}</h2>
      <div className="p-5 space-y-6">
        <Field label={s.titleLabel}>
          {(props) => (
            <input {...props} value={form.title} onChange={(e) => set('title')(e.target.value)} required maxLength={120} dir="auto" className={`${inputClass} text-start`} />
          )}
        </Field>
        <ChoiceChips name="source" label={s.sourceLabel} value={form.sourceLanguage} onChange={set('sourceLanguage')}
          options={Object.entries(s.sources).map(([value, label]) => ({ value, label }))} />
        <ChoiceChips name="style" label={s.styleLabel} value={form.arabicStyle} onChange={set('arabicStyle')}
          options={Object.entries(s.styles).map(([value, label]) => ({ value, label }))} />

        <section aria-labelledby="characters-title">
          <h3 id="characters-title" className="font-display text-2xl text-manga-ink">{s.characters}</h3>
          <p className="mt-1 text-sm text-gray-600 leading-relaxed">{s.charactersHint}</p>
          {form.characters.length > 0 && (
            <ul className="mt-3 space-y-3">
              {form.characters.map((character, index) => (
                <CharacterRow
                  key={character.key}
                  character={character}
                  onChange={(next) => updateCharacter(index, next)}
                  onRemove={() => setForm((f) => ({ ...f, characters: f.characters.filter((_, i) => i !== index) }))}
                />
              ))}
            </ul>
          )}
          {form.characters.length < MAX_CHARACTERS && (
            <Button variant="ghost" size="sm" icon={faPlus} onClick={addCharacter} className="mt-3">{s.addCharacter}</Button>
          )}
        </section>

        <Field label={s.notes}>
          {(props) => (
            <textarea {...props} value={form.notes} onChange={(e) => set('notes')(e.target.value)} rows={4} maxLength={2000}
              placeholder={s.notesHint} className={`${inputClass} resize-y`} />
          )}
        </Field>

        {error && <Notice>{errorText(t, error)}</Notice>}
      </div>

      <div className="sticky bottom-0 bg-white border-t-[4px] border-manga-ink px-5 py-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" busy={saving} disabled={!dirty || !form.title.trim()}>{saving ? s.saving : s.save}</Button>
        <p className="text-sm font-bold" aria-live="polite">
          {dirty && <span className="text-manga-red">{s.unsaved}</span>}
          {!dirty && savedAt && <span className="text-manga-ink"><FontAwesomeIcon icon={faCircleCheck} className="me-1.5" />{s.saved}</span>}
        </p>
        <p className="basis-full text-xs text-gray-500">{s.settingsNote}</p>
      </div>
    </form>
  );
}
