export function suppressibleDialog(entity, message, title, suppress) {
    if (suppress) {
        console.error(message, entity)
        throw Error(message);
    } else {
        new foundry.applications.api.DialogV2({
            window: {title},
            content: message,
            buttons: [{action: "ok", label: "Ok", icon: "fas fa-check", default: true}]
        }).render({force: true});
    }
}
