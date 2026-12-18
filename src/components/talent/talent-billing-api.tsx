import { useMemo } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  listTalentBillingDocs,
  getTalentBillingDocFull,
  saveTalentBillingDoc,
  sendTalentBillingDoc,
  markTalentBillingDocSent,
  getTalentSendBlock,
  updateTalentBillingDocStatus,
  deleteTalentBillingDoc,
  convertTalentQuoteToInvoice,
  reserveTalentInvoiceNumber,
  getTalentBillingSettings,
  listTalentInvoicePayments,
  recordTalentInvoicePayment,
  deleteTalentInvoicePayment,
  listTalentClients,
  saveTalentClient,
  checkTalentClientDuplicates,
} from "@/lib/talent-billing.functions";
import type { BillingApi } from "@/components/billing/billing-api";

/** The talent's own quotes, invoices, payments and client book. */
export function useTalentBillingApi(): BillingApi {
  const listDocs = useServerFn(listTalentBillingDocs);
  const getFull = useServerFn(getTalentBillingDocFull);
  const save = useServerFn(saveTalentBillingDoc);
  const send = useServerFn(sendTalentBillingDoc);
  const markSent = useServerFn(markTalentBillingDocSent);
  const sendBlock = useServerFn(getTalentSendBlock);
  const setStatus = useServerFn(updateTalentBillingDocStatus);
  const remove = useServerFn(deleteTalentBillingDoc);
  const convert = useServerFn(convertTalentQuoteToInvoice);
  const reserveInvoiceNumber = useServerFn(reserveTalentInvoiceNumber);
  const getSettings = useServerFn(getTalentBillingSettings);
  const listPayments = useServerFn(listTalentInvoicePayments);
  const recordPayment = useServerFn(recordTalentInvoicePayment);
  const deletePayment = useServerFn(deleteTalentInvoicePayment);
  const listClients = useServerFn(listTalentClients);
  const saveClient = useServerFn(saveTalentClient);
  const checkClientDuplicates = useServerFn(checkTalentClientDuplicates);
  return useMemo(
    (): BillingApi => ({
      scope: "talent",
      features: { talent: false, senderVerification: false, clientManager: false },
      clientHint: () => <>Change these details under Clients. </>,
      listDocs: () => listDocs(),
      getFull,
      save,
      send,
      markSent,
      sendBlock,
      setStatus,
      remove,
      convert,
      reserveInvoiceNumber: () => reserveInvoiceNumber(),
      getSettings: () => getSettings(),
      listPayments,
      recordPayment,
      deletePayment,
      listClients,
      saveClient,
      checkClientDuplicates,
    }),
    [
      listDocs,
      getFull,
      save,
      send,
      markSent,
      sendBlock,
      setStatus,
      remove,
      convert,
      reserveInvoiceNumber,
      getSettings,
      listPayments,
      recordPayment,
      deletePayment,
      listClients,
      saveClient,
      checkClientDuplicates,
    ],
  );
}
