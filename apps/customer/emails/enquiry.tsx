import { Body, Button, Container, Head, Heading, Hr, Html, Preview, Section, Text } from "react-email"

export type EnquiryProps = { name: string; phone: string; email: string; topic: string; message: string }

const label = { margin: "16px 0 0", fontSize: 12, color: "#8a7d6b", textTransform: "uppercase" as const }
const value = { margin: "4px 0 0", fontSize: 16, color: "#1f1a14", whiteSpace: "pre-wrap" as const }

/** Sent to the team when a visitor uses the landing page contact form. */
export function EnquiryEmail({ name, phone, email, topic, message }: EnquiryProps) {
  const rows = [
    ["Name", name],
    ["Mobile", `+91 ${phone}`],
    ["Email", email],
    ["Needs help with", topic],
    ["Message", message],
  ]
  return (
    <Html lang="en">
      <Head />
      <Preview>{`${name} asked about: ${topic}`}</Preview>
      <Body style={{ margin: 0, padding: 24, backgroundColor: "#fffaf0", fontFamily: "Arial, sans-serif" }}>
        <Container style={{ maxWidth: 560, backgroundColor: "#ffffff", border: "1px solid #eadfcd", borderRadius: 12 }}>
          <Section style={{ padding: "20px 32px", backgroundColor: "#d71920", borderRadius: "12px 12px 0 0" }}>
            <Heading style={{ margin: 0, fontSize: 20, color: "#ffffff" }}>Total Vastu: new enquiry</Heading>
          </Section>
          <Section style={{ padding: "8px 32px 28px" }}>
            {rows.map(([title, text]) => (
              <Section key={title}>
                <Text style={label}>{title}</Text>
                <Text style={value}>{text}</Text>
              </Section>
            ))}
            <Hr style={{ margin: "24px 0", borderColor: "#eadfcd" }} />
            <Button
              href={`mailto:${email}`}
              style={{ padding: "12px 24px", backgroundColor: "#d71920", color: "#ffffff", borderRadius: 8, fontWeight: 600 }}
            >
              Reply to {name}
            </Button>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}
