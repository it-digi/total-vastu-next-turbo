import { Body, Container, Head, Heading, Hr, Html, Preview, Section, Text } from "react-email"

export type ConsultantApplicationProps = {
  name: string
  phone: string
  age: string
  qualification: string
  experienceYears: string
  experienceDetails: string
  panLast4: string
  aadhaarLast4: string
  accountHolder: string
  bankName: string
  accountLast4: string
  ifsc: string
}

const label = { margin: "16px 0 0", fontSize: 12, color: "#8a7d6b", textTransform: "uppercase" as const }
const value = { margin: "4px 0 0", fontSize: 16, color: "#1f1a14", whiteSpace: "pre-wrap" as const }
const heading = { margin: "28px 0 0", fontSize: 15, color: "#d71920" }

/**
 * Sent to the team when someone submits /consultant_form. PAN, Aadhaar and the account number are shown MASKED on
 * purpose: email is not a safe place for them (and UIDAI rules forbid sharing full Aadhaar numbers this way). The full
 * numbers are in the admin portal, under Applications.
 */
export function ConsultantApplicationEmail(p: ConsultantApplicationProps) {
  const years = `${p.experienceYears} ${p.experienceYears === "1" ? "year" : "years"}`
  const groups: [string, [string, string][]][] = [
    [
      "About",
      [
        ["Name", p.name],
        ["Mobile", `+91 ${p.phone}`],
        ["Age", p.age],
        ["Qualification", p.qualification],
        ["Experience in Vastu", years],
        ...(p.experienceDetails ? ([["About their experience", p.experienceDetails]] as [string, string][]) : []),
      ],
    ],
    [
      "Identity (KYC)",
      [
        ["PAN", `••••••${p.panLast4}`],
        ["Aadhaar", `•••• •••• ${p.aadhaarLast4}`],
      ],
    ],
    [
      "Bank account",
      [
        ["Account holder", p.accountHolder],
        ["Bank", p.bankName],
        ["Account number", `•••• ${p.accountLast4}`],
        ["IFSC", p.ifsc],
      ],
    ],
  ]
  return (
    <Html lang="en">
      <Head />
      <Preview>{`New consultant application: ${p.name}, ${years} in Vastu`}</Preview>
      <Body style={{ margin: 0, padding: 24, backgroundColor: "#fffaf0", fontFamily: "Arial, sans-serif" }}>
        <Container style={{ maxWidth: 560, backgroundColor: "#ffffff", border: "1px solid #eadfcd", borderRadius: 12 }}>
          <Section style={{ padding: "20px 32px", backgroundColor: "#d71920", borderRadius: "12px 12px 0 0" }}>
            <Heading style={{ margin: 0, fontSize: 20, color: "#ffffff" }}>Total Vastu: new consultant application</Heading>
          </Section>
          <Section style={{ padding: "0 32px 28px" }}>
            {groups.map(([title, rows]) => (
              <Section key={title}>
                <Heading as="h2" style={heading}>{title}</Heading>
                {rows.map(([t, text]) => (
                  <Section key={t}>
                    <Text style={label}>{t}</Text>
                    <Text style={value}>{text}</Text>
                  </Section>
                ))}
              </Section>
            ))}
            <Hr style={{ margin: "24px 0", borderColor: "#eadfcd" }} />
            <Text style={{ margin: 0, fontSize: 13, color: "#8a7d6b" }}>
              PAN, Aadhaar and account numbers are masked in this email. The full details are in the Total Vastu admin portal, under Applications.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}
