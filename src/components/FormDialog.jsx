import { useId } from "react";
import { Dialog, DialogTitle, DialogContent, IconButton } from "@mui/material";
import { X } from "lucide-react";
export default function FormDialog({ open = true, title, onClose, busy = false, maxWidth = "md", children }) {
 const titleId = useId();
 return <Dialog open={open} onClose={(_, reason) => { if (!busy && reason !== "backdropClick") onClose?.(); }} fullWidth maxWidth={maxWidth} dir="rtl" className="app-form-dialog" aria-labelledby={titleId} disableEscapeKeyDown={busy}>
  <div className="app-form-dialog-header"><DialogTitle id={titleId}>{title}</DialogTitle><IconButton type="button" onClick={onClose} disabled={busy} aria-label="إغلاق النموذج"><X size={21} /></IconButton></div>
  <DialogContent className="app-form-dialog-body" dividers>{children}</DialogContent>
 </Dialog>;
}
