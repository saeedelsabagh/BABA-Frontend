import { MuiTextarea } from "./MuiControls.jsx";

export default function NoteField({
  label = "ملاحظات",
  value = "",
  onChange,
  compact = false,
  rows = 2,
  placeholder = "اكتب ملاحظة...",
  disabled = false,
}) {
  return (
    <label
      className="record-note-field"
      style={{
        display: "grid",
        gap: 5,
        minWidth: compact ? 180 : 0,
        width: "100%",
        margin: 0,
        color: "#405875",
        fontSize: compact ? 12 : 14,
        fontWeight: 600,
      }}
    >
      <span>{label}</span>
      <MuiTextarea
        className="record-note-control"
        value={value || ""}
        onChange={onChange}
        rows={compact ? 1 : rows}
        maxRows={compact ? 3 : 6}
        inputProps={{ maxLength: 1000, "aria-label": label }}
        placeholder={placeholder}
        disabled={disabled}
        fullWidth
      />
    </label>
  );
}
