/**
 * Enrich stored HTML for display on an ApplicationV2 sheet. The v1 `{{editor}}` helper did this and wired up the
 * editor; on AppV2 sheets the `<prose-mirror>` element edits the raw value and shows this enriched copy.
 * @param {string} html
 * @param {foundry.abstract.Document} relativeTo
 * @return {Promise<string>}
 */
export async function enrichForSheet(html, relativeTo) {
    if (!html) return "";
    const TextEditor = foundry.applications.ux.TextEditor.implementation;
    try {
        return await TextEditor.enrichHTML(`${html}`, {relativeTo, secrets: relativeTo?.isOwner ?? false});
    } catch (err) {
        console.warn("SWSE | could not enrich sheet HTML", err);
        return `${html}`;
    }
}
