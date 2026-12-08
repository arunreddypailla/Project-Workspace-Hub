export const asArray = (value) => {
    if (value === undefined)
        return [];
    return Array.isArray(value) ? value : [value];
};
const entities = {
    amp: "&",
    apos: "'",
    gt: ">",
    ldquo: '"',
    lsquo: "'",
    nbsp: " ",
    mdash: "-",
    quot: '"',
    rdquo: '"',
    rsquo: "'",
    lt: "<",
};
const decodeEntities = (value) => value
    .replace(/&#(x[\da-f]+|\d+);/gi, (_, code) => {
    const radix = code.toLowerCase().startsWith("x") ? 16 : 10;
    return String.fromCodePoint(Number.parseInt(code.replace(/^x/i, ""), radix));
})
    .replace(/&([a-z]+);/gi, (_, name) => entities[name.toLowerCase()] ?? "");
export const cleanText = (value) => {
    if (Array.isArray(value))
        return cleanText(value[0]);
    if (value === null || value === undefined)
        return "";
    if (typeof value === "object") {
        const record = value;
        const nestedText = record["#text"] ?? record["_"] ?? record.text ?? record.name;
        return nestedText === undefined ? "" : cleanText(nestedText);
    }
    return String(value)
        .replace(/<[^>]*>/g, " ")
        .replace(/&(?:#x[\da-f]+|#\d+|[a-z]+);/gi, (entity) => decodeEntities(entity))
        .replace(/\s+/g, " ")
        .trim();
};
export const limitWords = (text, maxWords = 100) => {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length <= maxWords)
        return text;
    return `${words.slice(0, maxWords).join(" ")}...`;
};
export const classifyStory = (title) => {
    const text = title.toLowerCase();
    if (/acqui|merg|takeover|buyout/.test(text))
        return { badge: "M&A", sector: "Corporate Deals" };
    if (/fund|invest|capital|raise/.test(text))
        return { badge: "Funding", sector: "Investment" };
    if (/energy|oil|power|renewable/.test(text))
        return { badge: "Energy", sector: "Energy" };
    if (/tech|ai|software|cloud|chip/.test(text))
        return { badge: "Technology", sector: "Technology" };
    if (/expand|launch|factory|plant|capacity/.test(text))
        return { badge: "Expansion", sector: "Growth" };
    return { badge: "Business", sector: "Business" };
};
export const normalizeTitle = (title) => title
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
