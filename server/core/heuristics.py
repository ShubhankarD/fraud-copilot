from typing import Dict, List

def _product_reg(product: str) -> str:
    m = {
        "Card": "Reg Z",
        "ACH": "Reg E",
        "Zelle": "Reg E",
        "Wire": "UCC 4A",
        "ATM": "Reg E",
    }
    return m.get(product, "Reg E")

def summarize_case(row: Dict) -> str:
    bullets = [
        f"Txn {row['txn_id']} for ${row['amount_usd']:.2f} at {row['merchant']} ({row['txn_country']}).",
        f"Channel: {row['channel']} • Product: {row['product']} • Timestamp: {row['timestamp']}.",
        f"Fraud score: {float(row['fraud_score']):.2f} (reason: {row['reason_code']}, rule: {row['rule_hit']}).",
        f"Customer segment: {row['customer_segment']} • Tenure: {row['tenure_days']} days • Prior disputes: {row['prior_disputes']}.",
        f"SLA target: {row['sla_target_hours']}h • Linked case: {row.get('linked_case') or 'none'}.",
    ]
    rec = recommend(row)
    return "\n".join([*("• " + b for b in bullets), "", f"Recommendation: {rec}"])

def recommend(row: Dict) -> str:
    fs = float(row['fraud_score'])
    rc = str(row['reason_code'])
    amt = float(row['amount_usd'])
    if fs >= 0.85 or rc in {'IP_TOR','GEO_HOP'} or amt >= 5000:
        return "Escalate to Tier 2 review and consider SAR if pattern persists."
    if fs >= 0.65:
        return "Contact customer via trusted channel; place temporary hold and monitor."
    return "Proceed with provisional credit workflow and close if customer confirms."

def next_best_action(row: Dict) -> str:
    contact = "- Call customer on number on-file; verify device and travel history.\n- Send secure message requesting confirmation."
    controls = "- Apply transaction hold; enable 2FA re-challenge; review device fingerprint; block new payees for 24h."
    compliance = f"- Map to {_product_reg(row['product'])}; document customer contact attempts; evaluate SAR if multiple related cases."
    return "\n".join(["Contact:", contact, "", "Controls:", controls, "", "Compliance:", compliance])

def explain_score(row: Dict) -> str:
    fs = float(row['fraud_score'])
    drivers: List[str] = []
    rc = str(row['reason_code'])
    if rc == "NEW_DEVICE":
        drivers.append("New device on account access within 24h of transaction.")
    if rc == "GEO_HOP":
        drivers.append("IP and device geolocation changed across distant regions.")
    if rc == "AMOUNT_ABOVE_P95":
        drivers.append("Amount above customer 95th percentile spend.")
    if rc == "NEW_PAYEE":
        drivers.append("First-time payee with no prior history.")
    if rc == "IP_TOR":
        drivers.append("IP address associated with TOR exit node.")
    if rc == "DEVICE_CHANGE":
        drivers.append("Recent device change combined with credential update.")
    if rc == "KYC_UPDATE":
        drivers.append("Recent profile/KYC update preceding transaction.")
    base = f"Model assigned score {fs:.2f}. Drivers: " + "; ".join(drivers) if drivers else f"Model assigned score {fs:.2f}."
    return base + " Mitigate via step-up auth and independent customer verification."

def draft_sar(row: Dict) -> str:
    pr = _product_reg(row['product'])
    return (
        "SAR Narrative (Draft): Customer activity indicates potential fraud. "
        f"Transaction {row['txn_id']} on {row['timestamp']} for ${row['amount_usd']:.2f} at {row['merchant']} "
        f"from {row['txn_country']} via {row['channel']}. Score {float(row['fraud_score']):.2f} "
        f"(reason {row['reason_code']}, rule {row['rule_hit']}). Segment {row['customer_segment']}, tenure {row['tenure_days']} days, prior disputes {row['prior_disputes']}. "
        f"Applicable regs: {pr}; evaluate BSA filing thresholds. This draft is for analyst refinement."
    )

def compliance_checklist(row: Dict) -> str:
    pr = _product_reg(row['product'])
    items = [
        f"Reg mapping: {pr} for {row['product']}",
        "Customer contact attempts documented",
        "Provisional credit assessment (if applicable)",
        "Device/IP analysis attached",
        "Monitoring for linked cases",
        "SAR evaluation if pattern across related accounts"
    ]
    return "\n".join("[] " + i for i in items)

def run_task(task: str, row: Dict) -> str:
    if task == "summarize":
        return summarize_case(row)
    if task == "next_best_action":
        return next_best_action(row)
    if task == "explain_score":
        return explain_score(row)
    if task == "draft_sar":
        return draft_sar(row)
    if task == "compliance_checklist":
        return compliance_checklist(row)
    return summarize_case(row)
