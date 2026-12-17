import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  listAgencyBillingDocs,
  updateAgencyBillingDocStatus,
  deleteAgencyBillingDoc,
  setBillingDocShared,
  convertQuoteToInvoice,
  reserveAgencyInvoiceNumber,
  getBillingDocFull,
  saveAgencyBillingDocFull,
  sendAgencyBillingDoc,
  markAgencyBillingDocSentManually,
  getAgencyBillingSettings,
  listAgencyTalentLinksLite,
  linkBillingDocToTalent,
  listInvoicePayments,
  recordInvoicePayment,
  deleteInvoicePayment,
  listAgencyClients,
  saveAgencyClient,
  checkAgencyClientDuplicates,
} from "@/lib/agency.functions";
import type { BillingApi } from "@/components/billing/billing-api";

/** The Agency portal's quotes, invoices, payments and client book. */
export function useAgencyBillingApi(): BillingApi {
  const listDocs = useServerFn(listAgencyBillingDocs);
  const getFull = useServerFn(getBillingDocFull);
  const save = useServerFn(saveAgencyBillingDocFull);
  const send = useServerFn(sendAgencyBillingDoc);
  const markSent = useServerFn(markAgencyBillingDocSentManually);
  const setStatus = useServerFn(updateAgencyBillingDocStatus);
  const remove = useServerFn(deleteAgencyBillingDoc);
  const convert = useServerFn(convertQuoteToInvoice);
  const reserveInvoiceNumber = useServerFn(reserveAgencyInvoiceNumber);
  const getSettings = useServerFn(getAgencyBillingSettings);
  const listPayments = useServerFn(listInvoicePayments);
  const recordPayment = useServerFn(recordInvoicePayment);
  const deletePayment = useServerFn(deleteInvoicePayment);
  const listClients = useServerFn(listAgencyClients);
  const saveClient = useServerFn(saveAgencyClient);
  const checkClientDuplicates = useServerFn(checkAgencyClientDuplicates);
  const setShared = useServerFn(setBillingDocShared);
  const roster = useServerFn(listAgencyTalentLinksLite);
  const linkDoc = useServerFn(linkBillingDocToTalent);
  return useMemo(
    (): BillingApi => ({
      scope: "agency",
      features: { talent: true, senderVerification: true, clientManager: true },
      clientHint: (clientId) => (
        <>
          Change these details on the{" "}
          <Link to="/agency/clients/$clientId" params={{ clientId }} className="tvp-link">
            client&apos;s page
          </Link>
          .{" "}
        </>
      ),
      listDocs: () => listDocs(),
      getFull,
      save,
      send,
      markSent,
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
      setShared,
      roster: () => roster(),
      linkDoc,
    }),
    [
      listDocs,
      getFull,
      save,
      send,
      markSent,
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
      setShared,
      roster,
      linkDoc,
    ],
  );
}
