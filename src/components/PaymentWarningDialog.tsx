"use client";

import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type PaymentWarningDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onContinue: () => void;
};

export default function PaymentWarningDialog({
  open,
  onOpenChange,
  onContinue,
}: PaymentWarningDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-red-400/30 bg-[#0B1E3F] text-white sm:max-w-md">
        <DialogHeader>
          <div
            aria-hidden="true"
            className="mb-1 grid size-12 place-items-center rounded-full bg-red-500/15 text-red-400"
          >
            <TriangleAlert size={25} />
          </div>
          <DialogTitle className="text-lg font-black">Payment warning</DialogTitle>
          <DialogDescription className="text-slate-300">
            To avoid possible payment delays or issues, do not use OPay to send
            payments to NnexoraPay. We recommend using a commercial bank
            account instead. This warning applies to payments you send, not the
            bank account you choose to receive a withdrawal.
          </DialogDescription>
        </DialogHeader>
        <Button
          onClick={onContinue}
          className="w-full bg-red-500 font-black text-white hover:bg-red-600"
        >
          I understand, continue
        </Button>
      </DialogContent>
    </Dialog>
  );
}
